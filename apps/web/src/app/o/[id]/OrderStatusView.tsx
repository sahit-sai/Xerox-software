'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { api, ApiError, rupees } from '@/components/client';
import type { PublicOrder } from '@/lib/types';

const FINAL = new Set(['printed', 'failed', 'cancelled', 'expired']);

export function OrderStatusView({ id }: { id: string }) {
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const key = decodeURIComponent(window.location.hash.slice(1));
    if (!key) return setMissing(true);
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const o = await api<PublicOrder>(`/api/orders/${id}`, { key });
        if (stop) return;
        setOrder(o);
        if (FINAL.has(o.status) && (o.status !== 'failed' || o.refundStatus !== 'pending')) return;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return setMissing(true);
      }
      timer = setTimeout(tick, document.hidden ? 8000 : 2500);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [id]);

  if (missing)
    return (
      <Shell>
        <h1 className="mt-10 text-3xl font-bold">Order not found</h1>
        <p className="mt-3 text-lg text-muted">Open the link from the phone you ordered on, or scan the kiosk screen again.</p>
      </Shell>
    );

  if (!order)
    return (
      <Shell>
        <div className="card mt-8 h-72 animate-pulse" />
      </Shell>
    );

  const view = describe(order);

  return (
    <Shell kiosk={order.kiosk.code}>
      <p className="mt-6 text-center text-sm font-medium text-muted">
        {order.kiosk.name}
        {order.kiosk.location ? ` · ${order.kiosk.location}` : ''}
      </p>

      <section className="card mt-3 px-6 pb-7 pt-6 text-center">
        <p className="label">{order.token ? 'Your token' : 'Order'}</p>
        <p className="font-display text-[112px] font-bold leading-none tracking-tight tabular" aria-live="polite">
          {order.token ?? 'Pending'}
        </p>
        <p className={`mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[15px] font-semibold ${TONE[view.tone]}`}>
          {view.live ? <span className="size-2 animate-pulse rounded-full bg-current" /> : null}
          {view.title}
        </p>
        {order.status === 'printing' && order.sheets ? (
          <div className="mx-auto mt-5 h-2 max-w-xs overflow-hidden rounded-full bg-line">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-700"
              style={{ width: `${Math.max(6, (order.printedSheets / order.sheets) * 100)}%` }}
            />
          </div>
        ) : null}
        <p className="mx-auto mt-4 max-w-sm leading-relaxed text-muted">{view.body}</p>
      </section>

      <Timeline order={order} />

      <section className="card mt-4 divide-y divide-line text-[15px]">
        <Row k="File" v={order.fileName} />
        <Row
          k="Pages"
          v={`${order.pageRange ? `${order.pageRange} (${order.pages})` : order.pages ?? order.pageCount}${order.copies > 1 ? ` × ${order.copies} copies` : ''}`}
        />
        <Row k="Print" v={`${order.colour ? 'Colour' : 'Black and white'}, ${order.duplex ? 'both sides' : 'one side'}`} />
        {order.amountPaise != null ? <Row k="Paid" v={order.paidAt ? rupees(order.amountPaise) : 'Not paid'} /> : null}
        {order.refundPaise > 0 ? (
          <Row
            k="Refund"
            v={`${rupees(order.refundPaise)} · ${order.refundStatus === 'processed' ? 'sent' : order.refundStatus === 'failed' ? 'needs attention' : 'on the way'}`}
          />
        ) : null}
      </section>

      <Link href={`/k/${order.kiosk.code}`} className="btn-ghost mt-6 w-full">
        Print something else
      </Link>
    </Shell>
  );
}

const TONE = {
  live: 'bg-accent-soft text-accent-ink',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-danger-soft text-danger',
  neutral: 'bg-paper text-muted ring-1 ring-line',
} as const;

function describe(o: PublicOrder): { title: string; body: string; tone: keyof typeof TONE; live?: boolean } {
  switch (o.status) {
    case 'draft':
    case 'awaiting_payment':
      return o.paidAt
        ? { title: 'Payment received', body: 'Adding you to the queue…', tone: 'live', live: true }
        : { title: 'Confirming payment', body: 'This usually takes a few seconds. Keep this page open.', tone: 'neutral', live: true };
    case 'held':
      return {
        title: 'Paid · waiting for you',
        body: 'Scan the QR code on the kiosk screen when you are standing at the kiosk, and printing will start.',
        tone: 'warn',
      };
    case 'queued':
      if (o.printerIssue)
        return { title: o.printerIssue, body: 'Your print is safe in the queue and will start once the kiosk is fixed. The owner has been alerted.', tone: 'warn' };
      return {
        title: o.queuePosition && o.queuePosition > 1 ? `${o.queuePosition - 1} ahead of you` : 'You’re next',
        body: 'Watch for your token on the kiosk screen.',
        tone: 'live',
        live: true,
      };
    case 'printing':
      return {
        title: o.printerIssue ?? `Printing ${Math.min(o.printedSheets + 1, o.sheets ?? 1)} of ${o.sheets} sheets`,
        body: 'Stay near the kiosk. Your pages are coming out now.',
        tone: o.printerIssue ? 'warn' : 'live',
        live: !o.printerIssue,
      };
    case 'printed':
      return { title: 'Ready to collect', body: 'Your pages are in the output tray. Thanks for using PrintQ.', tone: 'ok' };
    case 'failed':
      return {
        title: 'Could not finish printing',
        body:
          o.refundPaise > 0
            ? `${o.printedSheets > 0 ? `${o.printedSheets} sheet${o.printedSheets === 1 ? '' : 's'} printed. ` : ''}${rupees(o.refundPaise)} is being refunded to your UPI account. Refunds usually arrive in 5 to 7 working days.`
            : 'The kiosk owner has been told and will sort this out.',
        tone: 'bad',
      };
    case 'cancelled':
      return { title: 'Cancelled', body: o.refundPaise > 0 ? `${rupees(o.refundPaise)} is being refunded.` : 'This order was cancelled.', tone: 'neutral' };
    case 'expired':
      return { title: 'Not paid', body: 'This order was never paid, so nothing was charged.', tone: 'neutral' };
  }
}

function Timeline({ order }: { order: PublicOrder }) {
  const steps = ['Paid', 'In queue', 'Printing', 'Ready'];
  const at: Record<string, number> = { draft: 0, awaiting_payment: 0, held: 1, queued: 2, printing: 3, printed: 4, failed: 3 };
  const reached = at[order.status] ?? 0;
  if (['cancelled', 'expired'].includes(order.status)) return null;
  return (
    <ol className="mt-4 grid grid-cols-4 gap-2" aria-label="Progress">
      {steps.map((s, i) => {
        const done = i < reached;
        const bad = order.status === 'failed' && i === 3;
        return (
          <li key={s} className="text-center">
            <div className={`h-1.5 rounded-full ${bad ? 'bg-danger' : done ? 'bg-accent' : 'bg-line'}`} />
            <p className={`mt-2 text-xs font-medium ${done ? 'text-ink' : 'text-faint'}`}>{s}</p>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <span className="shrink-0 text-muted">{k}</span>
      <span className="truncate text-right font-medium">{v}</span>
    </div>
  );
}

function Shell({ children, kiosk }: { children: React.ReactNode; kiosk?: string }) {
  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-12 pt-4">
      <header className="flex items-center justify-between py-2">
        <Link href={kiosk ? `/k/${kiosk}` : '/'}>
          <Logo size={26} />
        </Link>
        {kiosk ? <span className="font-mono text-sm tracking-widest text-faint">{kiosk}</span> : null}
      </header>
      {children}
    </main>
  );
}
