import 'server-only';
import { db } from './db';
import { env, paymentMode } from './env';
import { HttpError } from './http';
import { randomKey, sha256, safeEqual } from './crypto';
import { kioskAvailability, PRINTER_TEXT, isOnline } from './kiosks';
import { ACCEPTED_TYPES, MAX_FILE_BYTES, preparePrintFile, DocumentError } from './documents';
import { createUploadTarget, readObject, writeObject, removeObjects, downloadUrl } from './storage';
import { parsePageRange, quote, refundFor } from './pricing';
import { createRazorpayOrder, refundPayment, verifyCheckoutSignature } from './razorpay';
import { checkPresence } from './presence';
import type { KioskRow, OrderRow, PublicOrder } from './types';

export async function logEvent(orderId: string | null, kioskId: string | null, type: string, detail: object = {}) {
  await db()`insert into order_events (order_id, kiosk_id, type, detail)
             values (${orderId}, ${kioskId}, ${type}, ${db().json(detail as any)})`;
}

// ---------------------------------------------------------------------------
// Customer side
// ---------------------------------------------------------------------------

export async function createOrder(input: {
  kiosk: KioskRow;
  fileName: string;
  fileBytes: number;
  fileMime: string;
  presence?: string | null;
}) {
  const { kiosk } = input;
  const avail = kioskAvailability(kiosk);
  if (!avail.accepting) throw new HttpError(409, `This kiosk can't take orders right now: ${avail.statusText.toLowerCase()}.`, 'kiosk_unavailable');

  const ext = ACCEPTED_TYPES[input.fileMime];
  if (!ext) throw new HttpError(415, 'Please choose a PDF, JPG or PNG file.');
  if (!(input.fileBytes > 0)) throw new HttpError(400, 'This file is empty.');
  if (input.fileBytes > MAX_FILE_BYTES) throw new HttpError(413, 'Files can be up to 25 MB.');

  const accessKey = randomKey();
  const fileName = input.fileName.replace(/[\u0000-\u001f]/g, '').slice(0, 120) || `document.${ext}`;
  const [row] = await db()<OrderRow[]>`
    insert into orders (kiosk_id, access_key_hash, present, file_key, file_name, file_mime, file_bytes)
    values (${kiosk.id}, ${sha256(accessKey)}, ${checkPresence(kiosk.code, input.presence)},
            'pending', ${fileName}, ${input.fileMime}, ${input.fileBytes})
    returning *`;
  const fileKey = `orders/${row.id}/original.${ext}`;
  await db()`update orders set file_key = ${fileKey} where id = ${row.id}`;
  const upload = await createUploadTarget(fileKey, input.fileMime);
  await logEvent(row.id, kiosk.id, 'created', { present: row.present, bytes: input.fileBytes });
  return { orderId: row.id, accessKey, upload };
}

/** Load an order for its customer. The access key lives only in the customer's link. */
export async function orderForCustomer(id: string, key: string | null): Promise<{ order: OrderRow; kiosk: KioskRow }> {
  if (!/^[0-9a-f-]{36}$/.test(id) || !key) throw new HttpError(404, 'Order not found');
  const [order] = await db()<OrderRow[]>`select * from orders where id = ${id}`;
  if (!order || !safeEqual(order.access_key_hash, sha256(key))) throw new HttpError(404, 'Order not found');
  const [kiosk] = await db()<KioskRow[]>`select * from kiosks where id = ${order.kiosk_id}`;
  return { order, kiosk };
}

/** Called after the phone finishes uploading: check the file and count its pages. */
export async function processUpload(order: OrderRow): Promise<OrderRow> {
  if (order.status !== 'draft') throw new HttpError(409, 'This file has already been processed.');
  if (order.page_count) return order;
  let buf: Buffer;
  try {
    buf = await readObject(order.file_key);
  } catch {
    throw new HttpError(400, 'The upload did not finish. Please choose the file again.');
  }
  if (buf.length > MAX_FILE_BYTES) throw new HttpError(413, 'Files can be up to 25 MB.');
  let prepared;
  try {
    prepared = await preparePrintFile(buf);
  } catch (e) {
    if (e instanceof DocumentError) throw new HttpError(422, e.message);
    throw e;
  }
  let fileKey = order.file_key;
  if (prepared.converted) {
    fileKey = `orders/${order.id}/print.pdf`;
    await writeObject(fileKey, prepared.pdf, 'application/pdf');
    await removeObjects([order.file_key]).catch(() => {});
  }
  const [row] = await db()<OrderRow[]>`
    update orders set page_count = ${prepared.pages}, file_key = ${fileKey}, file_bytes = ${buf.length}, updated_at = now()
    where id = ${order.id} returning *`;
  return row;
}

export interface CheckoutOptions {
  pageRange?: string | null;
  copies: number;
  colour: boolean;
  duplex: boolean;
}

export type CheckoutResult =
  | { mode: 'razorpay'; keyId: string; rpOrderId: string; amountPaise: number; kioskName: string }
  | { mode: 'test'; amountPaise: number };

export async function checkout(order: OrderRow, kiosk: KioskRow, opts: CheckoutOptions): Promise<CheckoutResult> {
  if (order.status !== 'draft' && order.status !== 'awaiting_payment')
    throw new HttpError(409, 'This order has already been paid for.', 'already_paid');
  if (!order.page_count) throw new HttpError(409, 'The file is still being checked.');

  const avail = kioskAvailability(kiosk);
  if (!avail.accepting) throw new HttpError(409, `This kiosk can't take orders right now: ${avail.statusText.toLowerCase()}.`, 'kiosk_unavailable');

  const range = parsePageRange(opts.pageRange, order.page_count);
  if (!range.ok) throw new HttpError(400, range.error);
  if (opts.colour && !kiosk.supports_colour) throw new HttpError(400, 'This kiosk prints in black and white only.');
  if (opts.duplex && !kiosk.supports_duplex) throw new HttpError(400, 'This kiosk prints on one side only.');
  const q = quote(kiosk, { pages: range.pages, copies: opts.copies, colour: opts.colour, duplex: opts.duplex });

  // Paper still needed by everyone ahead in the queue.
  const [{ ahead }] = await db()<{ ahead: number }[]>`
    select coalesce(sum(sheets - printed_sheets), 0)::int as ahead from orders
    where kiosk_id = ${kiosk.id} and status in ('queued','printing','held')`;
  if (ahead + q.sheets > kiosk.paper_level)
    throw new HttpError(409, `The kiosk only has paper for about ${Math.max(0, kiosk.paper_level - ahead)} more sheets right now. Try fewer pages or copies.`, 'low_paper');

  const mode = paymentMode();
  if (mode === 'off') throw new HttpError(503, 'Payments are not available right now.', 'payments_off');

  const sameAsBefore =
    order.status === 'awaiting_payment' &&
    order.rp_order_id &&
    order.amount_paise === q.totalPaise &&
    order.page_range === range.range &&
    order.copies === q.copies &&
    order.colour === (opts.colour && kiosk.supports_colour) &&
    order.duplex === (opts.duplex && kiosk.supports_duplex && range.pages > 1);

  let rpOrderId = order.rp_order_id;
  if (!sameAsBefore) {
    rpOrderId =
      mode === 'razorpay'
        ? (await createRazorpayOrder(q.totalPaise, `pq_${order.id}`, { order_id: order.id, kiosk: kiosk.code })).id
        : `test_order_${randomKey(9)}`;
    await db()`
      update orders set
        status = 'awaiting_payment', page_range = ${range.range}, pages = ${q.pages}, copies = ${q.copies},
        colour = ${opts.colour && kiosk.supports_colour}, duplex = ${q.sheets < q.sides},
        sheets = ${q.sheets}, amount_paise = ${q.totalPaise}, rp_order_id = ${rpOrderId}, updated_at = now()
      where id = ${order.id} and status in ('draft','awaiting_payment')`;
    await logEvent(order.id, kiosk.id, 'checkout', { amount: q.totalPaise, sheets: q.sheets, rp_order: rpOrderId });
  }

  if (mode === 'razorpay') {
    return { mode, keyId: env.razorpayKeyId!, rpOrderId: rpOrderId!, amountPaise: q.totalPaise, kioskName: kiosk.name };
  }
  return { mode: 'test', amountPaise: q.totalPaise };
}

function paymentError(e: unknown): never {
  const msg = String((e as Error)?.message ?? e);
  if (msg.includes('order_mismatch') || msg.includes('amount_mismatch'))
    throw new HttpError(409, 'This payment does not match your order. If money was taken it will be refunded automatically.', 'mismatch');
  if (msg.includes('bad_state')) throw new HttpError(409, 'This order can no longer be paid for.', 'bad_state');
  throw e;
}

export async function markPaid(orderId: string, rpOrderId: string, paymentId: string, amount: number, contact: string | null) {
  try {
    const [row] = await db()<OrderRow[]>`select * from printq_mark_paid(${orderId}, ${rpOrderId}, ${paymentId}, ${amount}, ${contact})`;
    return row;
  } catch (e) {
    paymentError(e);
  }
}

export async function confirmCheckout(order: OrderRow, body: { rpOrderId: string; paymentId: string; signature: string }) {
  if (paymentMode() !== 'razorpay') throw new HttpError(400, 'Online payments are not enabled.');
  if (!verifyCheckoutSignature(body.rpOrderId, body.paymentId, body.signature))
    throw new HttpError(400, 'We could not verify this payment.', 'bad_signature');
  return markPaid(order.id, body.rpOrderId, body.paymentId, order.amount_paise!, null);
}

export async function testPay(order: OrderRow) {
  if (paymentMode() !== 'test') throw new HttpError(403, 'Test payments are disabled.');
  if (order.status !== 'awaiting_payment' || !order.rp_order_id) throw new HttpError(409, 'Start checkout first.');
  return markPaid(order.id, order.rp_order_id, `test_pay_${randomKey(9)}`, order.amount_paise!, null);
}

export async function releaseHeld(order: OrderRow, kiosk: KioskRow, presence: string | null) {
  if (order.status !== 'held') return order;
  if (!checkPresence(kiosk.code, presence)) throw new HttpError(403, 'Scan the QR code on the kiosk screen to start printing.', 'not_present');
  const [row] = await db()<OrderRow[]>`
    update orders set status = 'queued', present = true, queued_at = now(), updated_at = now()
    where id = ${order.id} and status = 'held' returning *`;
  if (row) await logEvent(order.id, kiosk.id, 'released');
  return row ?? order;
}

export async function toPublicOrder(order: OrderRow, kiosk: KioskRow): Promise<PublicOrder> {
  let queuePosition: number | null = null;
  if (order.status === 'queued') {
    const [r] = await db()<{ n: number }[]>`
      select count(*)::int as n from orders
      where kiosk_id = ${kiosk.id}
        and (status = 'printing' or (status = 'queued' and (queued_at, created_at) < (${order.queued_at}, ${order.created_at})))`;
    queuePosition = r.n + 1;
  }
  const printerProblem =
    (order.status === 'queued' || order.status === 'printing') &&
    (!isOnline(kiosk) || !['ready', 'printing'].includes(kiosk.printer_state))
      ? isOnline(kiosk)
        ? PRINTER_TEXT[kiosk.printer_state]
        : 'Kiosk offline'
      : null;
  return {
    id: order.id,
    status: order.status,
    kiosk: { code: kiosk.code, name: kiosk.name, location: kiosk.location },
    token: order.token_no,
    fileName: order.file_name,
    pageCount: order.page_count,
    pageRange: order.page_range,
    pages: order.pages,
    copies: order.copies,
    colour: order.colour,
    duplex: order.duplex,
    sheets: order.sheets,
    amountPaise: order.amount_paise,
    queuePosition,
    printedSheets: order.printed_sheets,
    failReason: order.fail_reason,
    refundPaise: order.refund_paise,
    refundStatus: order.refund_status,
    printerIssue: printerProblem,
    paidAt: order.paid_at?.toISOString() ?? null,
    printedAt: order.printed_at?.toISOString() ?? null,
    createdAt: order.created_at.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

/** Refund part or all of a paid order. Never refunds more than was paid. */
export async function issueRefund(order: OrderRow, amountPaise: number, reason: string): Promise<OrderRow> {
  const paid = order.amount_paise ?? 0;
  const amount = Math.min(amountPaise, paid - order.refund_paise);
  if (!order.paid_at || !order.rp_payment_id || amount <= 0) return order;

  let refundId: string;
  let status: 'processed' | 'pending' | 'failed';
  if (order.rp_payment_id.startsWith('test_')) {
    refundId = `test_refund_${randomKey(9)}`;
    status = 'processed';
  } else {
    try {
      const r = await refundPayment(order.rp_payment_id, amount, { order_id: order.id, reason: reason.slice(0, 200) });
      refundId = r.id;
      status = r.status === 'processed' ? 'processed' : 'pending';
    } catch (e) {
      await logEvent(order.id, order.kiosk_id, 'refund_failed', { amount, error: String((e as Error).message) });
      const [row] = await db()<OrderRow[]>`update orders set refund_status = 'failed', updated_at = now() where id = ${order.id} returning *`;
      return row;
    }
  }
  const [row] = await db()<OrderRow[]>`
    update orders set refund_paise = refund_paise + ${amount}, refund_id = ${refundId}, refund_status = ${status},
      refunded_at = now(), updated_at = now()
    where id = ${order.id} returning *`;
  await logEvent(order.id, order.kiosk_id, 'refunded', { amount, refund_id: refundId, reason });
  return row;
}

// ---------------------------------------------------------------------------
// Kiosk agent side
// ---------------------------------------------------------------------------

export const LEASE_SECONDS = 90;

export async function claimNext(kiosk: KioskRow) {
  const [job] = await db()<OrderRow[]>`select * from printq_claim_next(${kiosk.id}, ${LEASE_SECONDS})`;
  if (!job) return null;
  let url = await downloadUrl(job.file_key, 15 * 60);
  if (url.startsWith('/')) url = (env.appUrl ?? '') + url;
  return {
    id: job.id,
    token: job.token_no,
    fileName: job.file_name,
    downloadUrl: url,
    pageRange: job.page_range,
    pages: job.pages,
    copies: job.copies,
    colour: job.colour,
    duplex: job.duplex,
    sheets: job.sheets,
    attempt: job.attempts,
  };
}

async function agentJob(kiosk: KioskRow, id: string): Promise<OrderRow> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, 'Job not found');
  const [job] = await db()<OrderRow[]>`select * from orders where id = ${id} and kiosk_id = ${kiosk.id}`;
  if (!job) throw new HttpError(404, 'Job not found');
  return job;
}

export async function reportProgress(kiosk: KioskRow, id: string, body: { submitted?: boolean; printedSheets?: number }) {
  const job = await agentJob(kiosk, id);
  if (job.status !== 'printing') throw new HttpError(409, `Job is ${job.status}`, 'not_printing');
  const printed = Math.max(0, Math.min(job.sheets ?? 0, Math.floor(body.printedSheets ?? job.printed_sheets)));
  await db()`
    update orders set
      lease_expires_at = now() + make_interval(secs => ${LEASE_SECONDS}),
      submitted_at = case when ${!!body.submitted} then coalesce(submitted_at, now()) else submitted_at end,
      printed_sheets = greatest(printed_sheets, ${printed}), updated_at = now()
    where id = ${id}`;
  if (body.submitted && !job.submitted_at) await logEvent(id, kiosk.id, 'submitted');
  return { ok: true };
}

export async function reportComplete(kiosk: KioskRow, id: string) {
  const job = await agentJob(kiosk, id);
  if (job.status === 'printed') return { ok: true };
  if (job.status !== 'printing') throw new HttpError(409, `Job is ${job.status}`, 'not_printing');
  const sql = db();
  await sql.begin(async (tx) => {
    await tx`update orders set status = 'printed', printed_sheets = sheets, printed_at = now(), lease_expires_at = null, updated_at = now()
             where id = ${id}`;
    await tx`update kiosks set paper_level = greatest(0, paper_level - ${job.sheets ?? 0}), updated_at = now() where id = ${kiosk.id}`;
  });
  await logEvent(id, kiosk.id, 'printed', { sheets: job.sheets });
  // The file is no longer needed once printed.
  removeObjects([job.file_key])
    .then(() => sql`update orders set file_deleted_at = now() where id = ${id}`)
    .catch(() => {});
  return { ok: true };
}

const PRINTER_PROBLEMS = new Set(['paper_out', 'jam', 'offline', 'error']);

/**
 * The agent could not finish a job.
 * If nothing came out and the printer itself is the problem, the job goes back
 * to the front of the queue and the kiosk stops taking new orders until fixed.
 * Otherwise the job fails and the customer is refunded for unprinted sheets.
 */
export async function reportFailure(
  kiosk: KioskRow,
  id: string,
  body: { reason: string; printedSheets?: number; printerState?: string },
) {
  const job = await agentJob(kiosk, id);
  if (job.status !== 'printing') return { ok: true, status: job.status };
  const printed = Math.max(0, Math.min(job.sheets ?? 0, Math.floor(body.printedSheets ?? 0)));
  const reason = (body.reason || 'Printer error').slice(0, 300);
  const printerState = PRINTER_PROBLEMS.has(body.printerState ?? '') ? body.printerState! : null;

  if (printed === 0 && printerState && job.attempts < 3) {
    await db()`update orders set status = 'queued', claimed_at = null, lease_expires_at = null, submitted_at = null, updated_at = now()
               where id = ${id}`;
    await db()`update kiosks set printer_state = ${printerState}, printer_message = ${reason}, updated_at = now() where id = ${kiosk.id}`;
    await logEvent(id, kiosk.id, 'requeued', { reason, printerState });
    return { ok: true, status: 'queued' };
  }

  const [failed] = await db()<OrderRow[]>`
    update orders set status = 'failed', fail_reason = ${reason}, printed_sheets = ${printed}, lease_expires_at = null, updated_at = now()
    where id = ${id} returning *`;
  if (printed > 0) await db()`update kiosks set paper_level = greatest(0, paper_level - ${printed}) where id = ${kiosk.id}`;
  if (printerState) await db()`update kiosks set printer_state = ${printerState}, printer_message = ${reason} where id = ${kiosk.id}`;
  await logEvent(id, kiosk.id, 'failed', { reason, printed });
  await issueRefund(failed, refundFor(failed.amount_paise ?? 0, failed.sheets ?? 0, printed), `Print failed: ${reason}`);
  return { ok: true, status: 'failed' };
}

// ---------------------------------------------------------------------------
// Owner actions
// ---------------------------------------------------------------------------

export async function ownerCancel(id: string) {
  const [o] = await db()<OrderRow[]>`
    update orders set status = 'cancelled', lease_expires_at = null, updated_at = now()
    where id = ${id} and status in ('draft','awaiting_payment','held','queued') returning *`;
  if (!o) throw new HttpError(409, 'Only orders that have not started printing can be cancelled.');
  await logEvent(id, o.kiosk_id, 'cancelled', { by: 'owner' });
  if (o.paid_at) await issueRefund(o, o.amount_paise ?? 0, 'Cancelled by kiosk owner');
  return o;
}

export async function ownerRequeue(id: string) {
  const [o] = await db()<OrderRow[]>`
    update orders set status = 'queued', queued_at = now(), attempts = 0, submitted_at = null, claimed_at = null,
      fail_reason = null, printed_sheets = 0, updated_at = now()
    where id = ${id} and status = 'failed' and refund_paise = 0 and file_deleted_at is null returning *`;
  if (!o) throw new HttpError(409, 'Only failed orders that have not been refunded can be printed again.');
  await logEvent(id, o.kiosk_id, 'requeued', { by: 'owner' });
  return o;
}

export async function ownerRefund(id: string) {
  const [o] = await db()<OrderRow[]>`select * from orders where id = ${id}`;
  if (!o) throw new HttpError(404, 'Order not found');
  if (!o.paid_at) throw new HttpError(409, 'This order was never paid.');
  if (o.status === 'queued' || o.status === 'printing') throw new HttpError(409, 'Cancel the order first.');
  return issueRefund(o, (o.amount_paise ?? 0) - o.refund_paise, 'Refunded by kiosk owner');
}

// ---------------------------------------------------------------------------
// Housekeeping
// ---------------------------------------------------------------------------

export async function runMaintenance() {
  const sql = db();
  const expired = await sql`
    update orders set status = 'expired', updated_at = now()
    where status in ('draft','awaiting_payment') and created_at < now() - interval '2 hours'
    returning id`;
  // Customer files are deleted 24 hours after the order ends, whatever happened.
  const stale = await sql<{ id: string; file_key: string }[]>`
    select id, file_key from orders
    where file_deleted_at is null and file_key <> 'pending'
      and status in ('printed','failed','cancelled','expired')
      and updated_at < now() - interval '24 hours'
    limit 500`;
  for (const o of stale) {
    try {
      await removeObjects([o.file_key]);
      await sql`update orders set file_deleted_at = now() where id = ${o.id}`;
    } catch (e) {
      console.warn('file cleanup failed', o.id, e);
    }
  }
  return { expired: expired.length, filesDeleted: stale.length };
}
