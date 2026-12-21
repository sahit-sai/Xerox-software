import Link from 'next/link';
import type { KioskRow, OrderStatus } from '@/lib/types';
import { isOnline, kioskAvailability, PRINTER_TEXT } from '@/lib/kiosks';

export function Panel({ title, action, children, className = '' }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title ? (
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}

const STATUS_STYLE: Record<OrderStatus, [string, string]> = {
  draft: ['Started', 'bg-paper text-faint ring-1 ring-line'],
  awaiting_payment: ['Unpaid', 'bg-paper text-muted ring-1 ring-line'],
  held: ['Held', 'bg-warn-soft text-warn'],
  queued: ['Queued', 'bg-accent-soft text-accent-ink'],
  printing: ['Printing', 'bg-accent text-white'],
  printed: ['Printed', 'bg-ok-soft text-ok'],
  failed: ['Failed', 'bg-danger-soft text-danger'],
  cancelled: ['Cancelled', 'bg-paper text-muted ring-1 ring-line'],
  expired: ['Expired', 'bg-paper text-faint ring-1 ring-line'],
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const [label, cls] = STATUS_STYLE[status];
  return <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

export function KioskHealth({ k }: { k: KioskRow }) {
  const online = isOnline(k);
  const { accepting, statusText } = kioskAvailability(k);
  const tone = accepting ? 'bg-ok' : online ? 'bg-warn' : 'bg-danger';
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={`size-2 rounded-full ${tone}`} />
      {online ? statusText : 'Offline'}
      {online && k.printer_message && !accepting ? <span className="text-faint">· {k.printer_message}</span> : null}
    </span>
  );
}

export function PaperBar({ k }: { k: KioskRow }) {
  const pct = Math.max(0, Math.min(100, (k.paper_level / k.paper_capacity) * 100));
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">Paper</span>
        <span className="tabular">
          {k.paper_level} / {k.paper_capacity}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full ${pct < 15 ? 'bg-danger' : pct < 35 ? 'bg-warn' : 'bg-accent'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ago(d: Date | null): string {
  if (!d) return 'never';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function istTime(d: Date | null): string {
  if (!d) return 'Never';
  return new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function KioskLink({ k }: { k: Pick<KioskRow, 'code' | 'name'> }) {
  return (
    <Link href={`/owner/kiosks/${k.code}`} className="font-medium hover:underline">
      {k.name}
    </Link>
  );
}

export { PRINTER_TEXT };
