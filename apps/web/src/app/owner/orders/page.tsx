import Link from 'next/link';
import { db } from '@/lib/db';
import { rupees } from '@/lib/pricing';
import type { KioskRow, OrderRow, OrderStatus } from '@/lib/types';
import { Panel, StatusBadge, istTime } from '../ui';
import { OrderActions } from '../forms';

const FILTERS: [string, string, OrderStatus[] | null][] = [
  ['live', 'In progress', ['held', 'queued', 'printing']],
  ['paid', 'All paid', null],
  ['failed', 'Failed', ['failed']],
  ['unpaid', 'Unpaid', ['draft', 'awaiting_payment', 'expired']],
];
const PAGE = 50;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ f?: string; k?: string; p?: string }> }) {
  const sp = await searchParams;
  const f = FILTERS.find(([id]) => id === sp.f) ?? FILTERS[1];
  const page = Math.max(0, Number(sp.p ?? 0) || 0);
  const sql = db();
  const kiosks = await sql<KioskRow[]>`select * from kiosks order by name`;
  const kiosk = kiosks.find((k) => k.code === sp.k);
  const statuses = f[2];
  const orders = await sql<(OrderRow & { kiosk_code: string })[]>`
    select o.*, k.code as kiosk_code from orders o join kiosks k on k.id = o.kiosk_id
    where ${statuses ? sql`o.status = any(${statuses}::order_status[])` : sql`o.paid_at is not null`}
      and ${kiosk ? sql`o.kiosk_id = ${kiosk.id}` : sql`true`}
    order by o.created_at desc
    limit ${PAGE + 1} offset ${page * PAGE}`;
  const more = orders.length > PAGE;
  const href = (o: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    const v = { f: f[0], k: sp.k, p: undefined, ...o };
    for (const [key, val] of Object.entries(v)) if (val !== undefined && val !== '') q.set(key, String(val));
    return `/owner/orders?${q}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold">Orders</h1>
        <a href={`/owner/export${kiosk ? `?k=${kiosk.code}` : ''}`} className="btn-ghost btn-sm">Download CSV</a>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([id, label]) => (
          <Link key={id} href={href({ f: id })} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${id === f[0] ? 'bg-accent-soft text-accent-ink' : 'bg-white text-muted ring-1 ring-line hover:text-ink'}`}>
            {label}
          </Link>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        <Link href={href({ k: '' })} className={`rounded-lg px-3 py-1.5 text-sm ${!kiosk ? 'font-semibold text-ink' : 'text-muted'}`}>All kiosks</Link>
        {kiosks.map((k) => (
          <Link key={k.id} href={href({ k: k.code })} className={`rounded-lg px-3 py-1.5 text-sm ${kiosk?.id === k.id ? 'font-semibold text-ink' : 'text-muted'}`}>
            {k.code}
          </Link>
        ))}
      </div>

      <Panel>
        {orders.length === 0 ? (
          <p className="p-8 text-center text-muted">No orders here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-faint">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 font-semibold">Token</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">File</th>
                  <th className="px-3 py-3 font-semibold">Print</th>
                  <th className="px-3 py-3 text-right font-semibold">Amount</th>
                  <th className="px-3 py-3 font-semibold">Time (IST)</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.slice(0, PAGE).map((o) => (
                  <tr key={o.id} className="align-top">
                    <td className="px-5 py-3.5">
                      <span className="font-display text-lg font-semibold tabular">{o.token_no ? `#${o.token_no}` : 'No token'}</span>
                      <span className="block text-xs text-faint">{o.kiosk_code}</span>
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={o.status} />
                      {o.fail_reason ? <span className="mt-1 block max-w-[220px] text-xs text-danger">{o.fail_reason}</span> : null}
                    </td>
                    <td className="max-w-[220px] px-3 py-3.5">
                      <span className="block truncate">{o.file_name}</span>
                      <span className="text-xs text-faint">{o.page_count ?? '?'} pages</span>
                    </td>
                    <td className="px-3 py-3.5 text-muted">
                      {o.pages ?? '?'}p{o.copies > 1 ? ` × ${o.copies}` : ''} · {o.colour ? 'Colour' : 'B&W'}
                      {o.duplex ? ' · 2-sided' : ''}
                      {o.sheets ? <span className="block text-xs text-faint">{o.printed_sheets}/{o.sheets} sheets</span> : null}
                    </td>
                    <td className="px-3 py-3.5 text-right tabular">
                      {o.amount_paise != null ? rupees(o.amount_paise) : 'Unpaid'}
                      {o.refund_paise > 0 ? (
                        <span className="block text-xs text-danger">
                          −{rupees(o.refund_paise)} {o.refund_status === 'failed' ? '(failed)' : o.refund_status === 'pending' ? '(pending)' : ''}
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-muted">{istTime(o.paid_at ?? o.created_at)}</td>
                    <td className="px-5 py-3.5">
                      <OrderActions
                        id={o.id}
                        canCancel={['held', 'queued'].includes(o.status) || (!!o.paid_at && o.status === 'awaiting_payment')}
                        canRequeue={o.status === 'failed' && o.refund_paise === 0 && !o.file_deleted_at}
                        canRefund={!!o.paid_at && !['queued', 'printing', 'held'].includes(o.status) && o.refund_paise < (o.amount_paise ?? 0)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <div className="flex justify-between">
        {page > 0 ? <Link className="btn-ghost btn-sm" href={href({ p: page - 1 })}>Newer</Link> : <span />}
        {more ? <Link className="btn-ghost btn-sm" href={href({ p: page + 1 })}>Older</Link> : null}
      </div>
    </div>
  );
}
