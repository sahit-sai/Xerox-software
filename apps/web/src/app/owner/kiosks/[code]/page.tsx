import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getKioskByCode } from '@/lib/kiosks';
import { dailyStats } from '@/lib/stats';
import { rupees } from '@/lib/pricing';
import { KioskHealth, PaperBar, Panel, ago, istTime } from '../../ui';
import { KioskSettingsForm, PaperForm, RotateKeyForm } from '../../forms';
import { appOrigin } from '@/lib/origin';

export default async function KioskDetail({ params }: { params: Promise<{ code: string }> }) {
  const k = await getKioskByCode((await params).code);
  if (!k) notFound();
  const origin = await appOrigin();
  const [days, events] = await Promise.all([
    dailyStats(30, k.id),
    db()<{ type: string; detail: any; created_at: Date; token_no: number | null }[]>`
      select e.type, e.detail, e.created_at, o.token_no from order_events e left join orders o on o.id = e.order_id
      where e.kiosk_id = ${k.id} order by e.created_at desc limit 25`,
  ]);
  const revenue = days.reduce((a, d) => a + d.revenuePaise - d.refundsPaise, 0);
  const cost = days.reduce((a, d) => a + d.costPaise, 0);
  const sheets = days.reduce((a, d) => a + d.sheets, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-sm tracking-widest text-faint">{k.code}</p>
          <h1 className="text-3xl font-bold">{k.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted">
            <KioskHealth k={k} />
            <span>Last seen {ago(k.last_seen_at)}</span>
            {k.agent_version ? <span>Agent {k.agent_version}</span> : null}
          </div>
        </div>
        <div className="flex gap-2">
          <a href={`/screen/${k.code}`} target="_blank" className="btn-ghost btn-sm">Open kiosk screen</a>
          <a href={`/k/${k.code}`} target="_blank" className="btn-ghost btn-sm">Customer page</a>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Revenue, 30 days" value={rupees(revenue)} />
        <Stat label="Profit, 30 days" value={rupees(revenue - cost)} />
        <Stat label="Sheets printed, 30 days" value={sheets.toLocaleString('en-IN')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Settings">
          <KioskSettingsForm k={{ ...k }} />
        </Panel>
        <div className="space-y-6">
          <Panel title="Paper">
            <div className="px-5 pt-5">
              <PaperBar k={k} />
              <p className="mt-2 text-xs text-faint">Counts down as pages print. New orders stop when the paper left can’t cover them.</p>
            </div>
            <PaperForm id={k.id} level={k.paper_level} />
          </Panel>
          <Panel title="Kiosk device">
            <div className="space-y-2 px-5 pt-5 text-sm text-muted">
              <p>
                Point the kiosk’s screen at <code className="text-ink">{origin}/screen/{k.code}</code> and run the PrintQ agent on its
                Raspberry Pi. See <code className="text-ink">apps/kiosk-agent/README.md</code>.
              </p>
            </div>
            <RotateKeyForm id={k.id} appUrl={origin} />
          </Panel>
        </div>
      </div>

      <Panel title="Recent activity">
        {events.length === 0 ? (
          <p className="p-5 text-muted">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {events.map((e, i) => (
              <li key={i} className="flex justify-between gap-4 px-5 py-3">
                <span>
                  {e.token_no ? <strong className="mr-2">#{e.token_no}</strong> : null}
                  {EVENT_TEXT[e.type] ?? e.type}
                  {e.detail?.reason ? <span className="text-muted"> · {String(e.detail.reason)}</span> : null}
                </span>
                <span className="whitespace-nowrap text-faint">{istTime(e.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

const EVENT_TEXT: Record<string, string> = {
  created: 'Order started',
  checkout: 'Checkout opened',
  paid: 'Paid',
  released: 'Customer arrived, released to queue',
  claimed: 'Sent to printer',
  submitted: 'Printer accepted the job',
  printed: 'Printed',
  failed: 'Print failed',
  requeued: 'Put back in queue',
  refunded: 'Refunded',
  refund_failed: 'Refund failed',
  cancelled: 'Cancelled',
  paper_set: 'Paper level set',
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular">{value}</p>
    </div>
  );
}
