'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { api, ApiError, rupees, saveOrder, savedOrders, uploadFile } from '@/components/client';
import { parsePageRange, quote } from '@/lib/pricing';
import type { PublicKiosk, PublicOrder } from '@/lib/types';

type Step = 'choose' | 'uploading' | 'options' | 'paying';

interface Draft {
  id: string;
  key: string;
  order: PublicOrder;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

const ACCEPT = 'application/pdf,image/jpeg,image/png';

export function OrderFlow({
  initialKiosk,
  presence,
  paymentMode,
}: {
  initialKiosk: PublicKiosk;
  presence: string | null;
  paymentMode: 'razorpay' | 'test' | 'off';
}) {
  const router = useRouter();
  const [kiosk, setKiosk] = useState(initialKiosk);
  const [step, setStep] = useState<Step>('choose');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [recent, setRecent] = useState<PublicOrder[]>([]);

  // Options
  const [allPages, setAllPages] = useState(true);
  const [range, setRange] = useState('');
  const [copies, setCopies] = useState(1);
  const [colour, setColour] = useState(false);
  const [duplex, setDuplex] = useState(false);

  const fileInput = useRef<HTMLInputElement>(null);

  // Keep kiosk status fresh while choosing.
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        setKiosk(await api<PublicKiosk>(`/api/kiosks/${kiosk.code}`));
      } catch {}
    }, 10_000);
    return () => clearInterval(t);
  }, [kiosk.code]);

  // Recent orders from this phone. Scanning the screen releases any held ones.
  useEffect(() => {
    const mine = savedOrders().filter((o) => o.kiosk === kiosk.code);
    Promise.all(
      mine.map(async (o) => {
        try {
          let ord = await api<PublicOrder>(`/api/orders/${o.id}`, { key: o.key });
          if (ord.status === 'held' && presence) {
            ord = await api<PublicOrder>(`/api/orders/${o.id}/release`, { method: 'POST', key: o.key, body: { presence } });
          }
          return { ...ord, _key: o.key } as PublicOrder & { _key: string };
        } catch {
          return null;
        }
      }),
    ).then((list) => setRecent(list.filter((x): x is PublicOrder & { _key: string } => !!x && !['draft', 'expired', 'cancelled'].includes(x.status))));
  }, [kiosk.code, presence]);

  const pageCount = draft?.order.pageCount ?? 0;
  const parsed = useMemo(() => parsePageRange(allPages ? '' : range, pageCount || 1), [allPages, range, pageCount]);
  const q = useMemo(
    () => quote(kiosk.rates, { pages: parsed.ok ? parsed.pages : 0, copies, colour, duplex }),
    [kiosk.rates, parsed, copies, colour, duplex],
  );

  async function onFile(file: File) {
    setError(null);
    if (!ACCEPT.split(',').includes(file.type)) return setError('Please choose a PDF, JPG or PNG file.');
    if (file.size > 25 * 1024 * 1024) return setError('Files can be up to 25 MB.');
    setStep('uploading');
    setProgress(0);
    try {
      const created = await api<{ orderId: string; accessKey: string; upload: any }>('/api/orders', {
        method: 'POST',
        body: { kioskCode: kiosk.code, fileName: file.name, fileBytes: file.size, fileMime: file.type, presence },
      });
      saveOrder({ id: created.orderId, key: created.accessKey, kiosk: kiosk.code, at: Date.now() });
      await uploadFile(created.upload, file, (f) => setProgress(Math.min(0.97, f)));
      setProgress(1);
      const order = await api<PublicOrder>(`/api/orders/${created.orderId}/uploaded`, { method: 'POST', key: created.accessKey });
      setDraft({ id: created.orderId, key: created.accessKey, order });
      setAllPages(true);
      setRange('');
      setCopies(1);
      setColour(false);
      setDuplex(false);
      setStep('options');
    } catch (e) {
      setError((e as Error).message);
      setStep('choose');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function pay() {
    if (!draft || !parsed.ok) return;
    setError(null);
    setStep('paying');
    try {
      const c = await api<any>(`/api/orders/${draft.id}/checkout`, {
        method: 'POST',
        key: draft.key,
        body: { pageRange: allPages ? null : range, copies, colour, duplex },
      });
      const done = () => router.push(`/o/${draft.id}#${draft.key}`);
      if (c.mode === 'test') {
        await api(`/api/orders/${draft.id}/test-pay`, { method: 'POST', key: draft.key });
        return done();
      }
      await loadRazorpay();
      const rzp = new window.Razorpay({
        key: c.keyId,
        order_id: c.rpOrderId,
        amount: c.amountPaise,
        currency: 'INR',
        name: 'PrintQ',
        description: `${q.sides} page${q.sides === 1 ? '' : 's'} at ${c.kioskName}`,
        config: { display: { preferences: { show_default_blocks: true } } },
        theme: { color: '#15171C' },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await api(`/api/orders/${draft.id}/confirm`, {
              method: 'POST',
              key: draft.key,
              body: { rpOrderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature },
            });
          } catch {
            // The Razorpay webhook will still record the payment; the status page waits for it.
          }
          done();
        },
        modal: { ondismiss: () => setStep('options'), confirm_close: true },
      });
      rzp.on('payment.failed', (r: any) => setError(r?.error?.description ?? 'Payment failed. No money was taken.'));
      rzp.open();
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.code === 'already_paid') router.push(`/o/${draft.id}#${draft.key}`);
      setStep('options');
    }
  }

  const r = kiosk.rates;

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pb-40 pt-4">
      <header className="flex items-center justify-between py-2">
        <Link href="/" aria-label="PrintQ home">
          <Logo size={26} />
        </Link>
        <span className="font-mono text-sm tracking-widest text-faint">{kiosk.code}</span>
      </header>

      <section className="mt-5">
        <h1 className="text-[28px] font-bold leading-tight">{kiosk.name}</h1>
        {kiosk.location ? <p className="mt-0.5 text-muted">{kiosk.location}</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <StatusChip ok={kiosk.accepting} text={kiosk.statusText} />
          {kiosk.accepting && kiosk.queueLength > 0 ? (
            <span className="rounded-lg bg-white px-2.5 py-1 text-muted ring-1 ring-line">
              {kiosk.queueLength} in queue
            </span>
          ) : null}
        </div>
      </section>

      {recent.length > 0 ? (
        <section className="mt-6 space-y-2">
          <p className="label">Your orders</p>
          {recent.map((o) => (
            <RecentOrder key={o.id} order={o as PublicOrder & { _key: string }} />
          ))}
        </section>
      ) : null}

      {error ? (
        <div role="alert" className="mt-6 rounded-[12px] bg-danger-soft px-4 py-3 text-[15px] text-danger">
          {error}
        </div>
      ) : null}

      {step === 'choose' || step === 'uploading' ? (
        <section className="mt-6">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            id="file"
            disabled={!kiosk.accepting || step === 'uploading'}
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
          <label
            htmlFor="file"
            className={`card flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-3 border-2 border-dashed border-line-2 p-8 text-center transition hover:border-ink ${
              !kiosk.accepting ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            {step === 'uploading' ? (
              <>
                <p className="font-display text-2xl font-semibold">
                  {progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : 'Checking your file…'}
                </p>
                <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress * 100}%` }} />
                </div>
              </>
            ) : (
              <>
                <span className="grid size-14 place-items-center rounded-[12px] bg-accent-soft text-accent">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                  </svg>
                </span>
                <span className="font-display text-2xl font-semibold">Choose a file to print</span>
                <span className="text-muted">PDF, JPG or PNG, up to 25 MB</span>
              </>
            )}
          </label>

          <div className="mt-6 card divide-y divide-line text-[15px]">
            <PriceRow label="Black and white" value={`${rupees(r.rate_bw_paise)} / page`} />
            {r.supports_colour ? <PriceRow label="Colour" value={`${rupees(r.rate_colour_paise)} / page`} /> : null}
            {r.supports_duplex && r.duplex_discount_pct > 0 ? (
              <PriceRow label="Both sides" value={`${r.duplex_discount_pct}% off`} />
            ) : null}
          </div>
          <p className="mt-4 px-1 text-sm leading-relaxed text-faint">
            Your file is only used for this print and is deleted once it prints. Pages that fail to print are refunded
            to your UPI account. See our <Link href="/terms" className="underline">terms</Link> and{' '}
            <Link href="/privacy" className="underline">privacy policy</Link>.
          </p>
        </section>
      ) : null}

      {(step === 'options' || step === 'paying') && draft ? (
        <section className="mt-6 space-y-4">
          <div className="card flex items-center gap-4 p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-paper font-display text-sm font-bold text-muted ring-1 ring-line">
              {draft.order.fileName.split('.').pop()?.toUpperCase().slice(0, 4)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{draft.order.fileName}</p>
              <p className="text-sm text-muted">
                {pageCount} page{pageCount === 1 ? '' : 's'}
              </p>
            </div>
            <button
              className="text-sm font-semibold text-accent-ink"
              onClick={() => {
                setDraft(null);
                setStep('choose');
              }}
              disabled={step === 'paying'}
            >
              Change
            </button>
          </div>

          <div className="card divide-y divide-line">
            {pageCount > 1 ? (
              <Option label="Pages">
                <Segmented
                  value={allPages ? 'all' : 'some'}
                  options={[
                    ['all', 'All'],
                    ['some', 'Choose'],
                  ]}
                  onChange={(v) => setAllPages(v === 'all')}
                />
              </Option>
            ) : null}
            {!allPages ? (
              <div className="px-4 pb-4 pt-1">
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder={`e.g. 1-3, 5 (of ${pageCount})`}
                  value={range}
                  onChange={(e) => setRange(e.target.value)}
                  aria-label="Pages to print"
                  aria-invalid={!parsed.ok}
                />
                {!parsed.ok && range ? <p className="mt-2 text-sm text-danger">{parsed.error}</p> : null}
              </div>
            ) : null}
            <Option label="Copies">
              <Stepper value={copies} min={1} max={50} onChange={setCopies} />
            </Option>
            {r.supports_colour ? (
              <Option label="Colour">
                <Segmented
                  value={colour ? 'c' : 'bw'}
                  options={[
                    ['bw', 'Black & white'],
                    ['c', 'Colour'],
                  ]}
                  onChange={(v) => setColour(v === 'c')}
                />
              </Option>
            ) : null}
            {r.supports_duplex && (parsed.ok ? parsed.pages : 0) > 1 ? (
              <Option label="Sides">
                <Segmented
                  value={duplex ? '2' : '1'}
                  options={[
                    ['1', 'One side'],
                    ['2', 'Both sides'],
                  ]}
                  onChange={(v) => setDuplex(v === '2')}
                />
              </Option>
            ) : null}
          </div>

          <div className="card space-y-2 p-4 text-[15px]">
            <div className="flex justify-between text-muted">
              <span>
                {q.sides} page{q.sides === 1 ? '' : 's'} × {rupees(q.ratePaise)}
              </span>
              <span className="tabular">{rupees(q.subtotalPaise)}</span>
            </div>
            {q.discountPaise > 0 ? (
              <div className="flex justify-between text-ok">
                <span>Both sides discount</span>
                <span className="tabular">−{rupees(q.discountPaise)}</span>
              </div>
            ) : null}
            {q.totalPaise > q.subtotalPaise - q.discountPaise ? (
              <div className="flex justify-between text-muted">
                <span>Minimum order</span>
                <span className="tabular">{rupees(q.totalPaise)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-2 text-muted">
              <span>Paper used</span>
              <span className="tabular">
                {q.sheets} sheet{q.sheets === 1 ? '' : 's'}
              </span>
            </div>
          </div>
        </section>
      ) : null}

      {(step === 'options' || step === 'paying') && draft ? (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-paper/95 backdrop-blur">
          <div className="mx-auto flex max-w-lg items-center gap-4 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
            <div>
              <p className="text-sm text-muted">Total</p>
              <p className="font-display text-3xl font-bold tabular">{rupees(q.totalPaise)}</p>
            </div>
            <button
              className="btn-accent ml-auto h-14 flex-1 text-[17px]"
              disabled={!parsed.ok || step === 'paying' || paymentMode === 'off' || !kiosk.accepting}
              onClick={pay}
            >
              {step === 'paying' ? 'Opening payment…' : paymentMode === 'test' ? 'Pay (test mode)' : 'Pay with UPI'}
            </button>
          </div>
          <p className="mx-auto max-w-lg px-4 pb-3 text-xs text-faint">
            By paying you agree to the <Link href="/terms" className="underline">terms</Link>.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment page. Check your connection.'));
    document.body.appendChild(s);
  });
}

export function StatusChip({ ok, text }: { ok: boolean; text: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1 font-medium ${
        ok ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'
      }`}
    >
      <span className={`size-2 rounded-full ${ok ? 'bg-ok' : 'bg-warn'}`} />
      {text}
    </span>
  );
}

function PriceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <span className="text-muted">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function Option({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-4 px-4 py-3">
      <span className="font-medium">{label}</span>
      {children}
    </div>
  );
}

function Segmented({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex rounded-[10px] bg-paper p-1 ring-1 ring-line" role="radiogroup">
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`h-9 rounded-lg px-3.5 text-sm font-semibold transition ${
            value === v ? 'bg-white text-ink shadow-[0_1px_2px_rgba(11,16,48,.12)] ring-1 ring-line' : 'text-muted hover:text-ink'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="inline-flex items-center rounded-[10px] bg-paper p-1 ring-1 ring-line">
      <button
        type="button"
        className="grid size-9 place-items-center rounded-lg text-xl font-semibold hover:bg-white disabled:opacity-30"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="Fewer copies"
      >
        −
      </button>
      <span className="w-10 text-center font-display text-lg font-semibold tabular" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className="grid size-9 place-items-center rounded-lg text-xl font-semibold hover:bg-white disabled:opacity-30"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="More copies"
      >
        +
      </button>
    </div>
  );
}

const SHORT_STATUS: Record<string, string> = {
  awaiting_payment: 'Waiting for payment',
  held: 'Scan the screen to print',
  queued: 'In queue',
  printing: 'Printing',
  printed: 'Ready to collect',
  failed: 'Could not print',
};

function RecentOrder({ order }: { order: PublicOrder & { _key: string } }) {
  return (
    <Link href={`/o/${order.id}#${order._key}`} className="card flex items-center gap-4 p-4 transition hover:border-ink">
      <span className="font-display text-3xl font-bold tabular">{order.token ? `#${order.token}` : 'Unpaid'}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{order.fileName}</span>
        <span className="text-sm text-muted">{SHORT_STATUS[order.status] ?? order.status}</span>
      </span>
      <span aria-hidden="true" className="text-faint">›</span>
    </Link>
  );
}
