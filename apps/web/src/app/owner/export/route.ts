import { db } from '@/lib/db';
import { isOwner } from '@/lib/owner-auth';

export const dynamic = 'force-dynamic';

/** Paid orders as CSV, for accounts and GST filing. */
export async function GET(req: Request) {
  if (!(await isOwner())) return new Response('Unauthorized', { status: 401 });
  const code = new URL(req.url).searchParams.get('k');
  const sql = db();
  const rows = await sql`
    select to_char(o.paid_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') as paid_at_ist,
           k.code as kiosk, o.token_no as token, o.status, o.file_name, o.pages, o.copies,
           case when o.colour then 'colour' else 'bw' end as colour, o.duplex, o.sheets, o.printed_sheets,
           round(o.amount_paise / 100.0, 2) as amount_inr, round(o.refund_paise / 100.0, 2) as refund_inr,
           o.rp_payment_id as razorpay_payment_id, o.id as order_id
    from orders o join kiosks k on k.id = o.kiosk_id
    where o.paid_at is not null and (${code}::text is null or k.code = ${code})
    order by o.paid_at desc limit 20000`;
  const cols = rows.columns.map((c) => c.name);
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    // Neutralise spreadsheet formulas in file names.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const body = [cols.join(','), ...rows.map((r) => cols.map((c) => esc((r as any)[c])).join(','))].join('\n');
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="printq-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
