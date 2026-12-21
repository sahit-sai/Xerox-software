import { json, fail, HttpError } from '@/lib/http';
import { refundPayment, verifyWebhookSignature } from '@/lib/razorpay';
import { db } from '@/lib/db';
import { logEvent, markPaid } from '@/lib/orders';
import type { OrderRow } from '@/lib/types';

/**
 * Razorpay calls this for every captured payment, even when the customer closed
 * the tab before returning, so it is the source of truth for payments.
 * Subscribe the webhook to: payment.captured, refund.processed, refund.failed.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get('x-razorpay-signature'))) return fail(401, 'Bad signature');
  const event = JSON.parse(raw);

  try {
    if (event.event === 'payment.captured') {
      const p = event.payload?.payment?.entity;
      if (!p?.order_id) return json({ ok: true, ignored: 'no order' });
      const [order] = await db()<OrderRow[]>`select * from orders where rp_order_id = ${p.order_id}`;
      if (!order) {
        await returnMoney(p, 'Payment for an outdated checkout');
        return json({ ok: true, refunded: true });
      }
      try {
        await markPaid(order.id, p.order_id, p.id, p.amount, p.contact ?? null);
      } catch (e) {
        // Paid for an order we can no longer print (cancelled, or amount changed): give it back.
        if (e instanceof HttpError) {
          await returnMoney(p, e.message, order.id, order.kiosk_id);
          return json({ ok: true, refunded: true });
        }
        throw e;
      }
    } else if (event.event === 'refund.processed' || event.event === 'refund.failed') {
      const r = event.payload?.refund?.entity;
      if (r?.id) {
        await db()`update orders set refund_status = ${event.event === 'refund.processed' ? 'processed' : 'failed'}
                   where refund_id = ${r.id}`;
      }
    }
  } catch (e) {
    console.error('razorpay webhook', e);
    return fail(500, 'Temporary error'); // Razorpay retries.
  }
  return json({ ok: true });
}

async function returnMoney(p: any, reason: string, orderId: string | null = null, kioskId: string | null = null) {
  try {
    const r = await refundPayment(p.id, p.amount, { reason });
    await logEvent(orderId, kioskId, 'orphan_payment_refunded', { payment: p.id, amount: p.amount, refund: r.id, reason });
  } catch (e) {
    await logEvent(orderId, kioskId, 'orphan_payment_refund_failed', { payment: p.id, amount: p.amount, error: String(e) });
  }
}
