import Link from 'next/link';
import { db } from '@/lib/db';
import { dailyStats } from '@/lib/stats';
import { rupees } from '@/lib/pricing';
import type { KioskRow, OrderRow } from '@/lib/types';
import { KioskHealth, PaperBar, Panel, StatusBadge, ago, KioskLink } from './ui';
import { OrderActions } from './forms';

export default async function OwnerOverview() {
  const sql = db();
  const [days, kiosks, attention, queues] = await Promise.all([
    dailyStats(14),
    sql<KioskRow[]>`select * from kiosks order by name`,
    sql<(OrderRow & { kiosk_name: string; kiosk_code: string })[]>`
      select o.*, k.name as kiosk_name, k.code as kiosk_code from orders o join kiosks k on k.id = o.kiosk_id
      where o.status = 'failed' and (o.refund_status is distinct from 'processed') and o.updated_at > now() - interval '7 days'
         or o.refund_status = 'failed'
      order by o.updated_at desc limit 10`,
    sql<{ kiosk_id: string; n: number }[]>`
      select kiosk_id, count(*)::int as n from orders where status in ('queued','printing') group by kiosk_id`,
  ]);
  const today = days[days.length - 1];
  const week = days.slice(-7);
  const sum = (xs: typeof days, f: (d: (typeof days)[number]) => number) => xs.reduce((a, d) => a + f(d), 0);
  const net = (d: (typeof days)[number]) => d.revenuePaise - d.refundsPaise;
  const max = Math.max(1, ...days.map(net));
  const queueOf = new Map(queues.map((q) => [q.kiosk_id, q.n]));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <h1 className="text-3xl font-bold">Overview</h1>
        <a href="/owner/export" className="btn-ghost btn-sm">Download orders (CSV)</a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Revenue today" value={rupees(net(today))} sub={`${today.orders} orders`} />
        <Kpi label="Profit today" value={rupees(net(today) - today.costPaise)} sub={`${today.sheets} sheets used`} />
        <Kpi label="Revenue, 7 days" value={rupees(sum(week, net))} sub={`${sum(week, (d) => d.orders)} orders`} />
        <Kpi label="Profit, 7 days" value={rupees(sum(week, net) - sum(week, (d) => d.costPaise))} sub="After paper and toner" />
      </div>

      <Panel title="Revenue, last 14 days">
        <div className="flex h-48 items-end gap-2 px-5 pb-4 pt-6">
          {days.map((d) => (
            <div key={d.day} className="group flex flex-1 flex-col items-center gap-2">
              <span className="text-[11px] text-muted opacity-0 transition group-hover:opacity-100">{rupees(net(d))}</span>
              <div
                className="w-full rounded-md bg-accent transition group-hover:bg-accent-ink"
                style={{ height: `${Math.max(2, (net(d) / max) * 120)}px` }}
                title={`${d.day}: ${rupees(net(d))}, ${d.orders} orders`}
              />
              <span className="text-[11px] text-faint">{Number(d.day.slice(8))}</span>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Panel title="Kiosks" action={<Link href="/owner/kiosks" className="text-sm font-medium text-accent-ink">Manage</Link>}>
          {kiosks.length === 0 ? (
            <p className="p-5 text-muted">
              No kiosks yet. <Link href="/owner/kiosks" className="font-medium text-ink underline">Add your first kiosk</Link>.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {kiosks.map((k) => (
                <li key={k.id} className="grid gap-3 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <KioskLink k={k} />
                      <p className="text-sm text-faint">
                        {k.code} · seen {ago(k.last_seen_at)}
                      </p>
                    </div>
                    <KioskHealth k={k} />
                  </div>
                  <div className="grid grid-cols-[1fr_auto] items-end gap-6">
                    <PaperBar k={k} />
                    <span className="text-sm text-muted">{queueOf.get(k.id) ?? 0} in queue</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Needs attention">
          {attention.length === 0 ? (
            <p className="p-5 text-muted">Nothing right now. Failed prints and refund problems show up here.</p>
          ) : (
            <ul className="divide-y divide-line">
              {attention.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-medium">
                      #{o.token_no} <StatusBadge status={o.status} />
                      <span className="text-sm font-normal text-faint">{o.kiosk_code}</span>
                    </p>
                    <p className="truncate text-sm text-muted">
                      {o.refund_status === 'failed' ? 'Refund failed. Retry it, or refund from the Razorpay dashboard.' : o.fail_reason}
                    </p>
                  </div>
                  <OrderActions
                    id={o.id}
                    canCancel={false}
                    canRequeue={o.status === 'failed' && o.refund_paise === 0 && !o.file_deleted_at}
                    canRefund={!!o.paid_at && o.refund_paise < (o.amount_paise ?? 0)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular">{value}</p>
      <p className="mt-1 text-sm text-faint">{sub}</p>
    </div>
  );
}
