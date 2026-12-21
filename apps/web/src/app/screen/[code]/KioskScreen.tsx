'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Logo } from '@/components/Logo';
import { rupees } from '@/components/client';
import type { PublicKiosk } from '@/lib/types';

interface ScreenData {
  kiosk: PublicKiosk;
  orderUrl: string;
  nowPrinting: { token: number; printed: number; sheets: number } | null;
  upNext: number[];
  ready: number[];
}

/**
 * Full-screen display for the kiosk's HDMI monitor (Chromium in kiosk mode).
 * Shows the ordering QR, which changes every minute, and the live queue.
 */
export function KioskScreen({ code }: { code: string }) {
  const [data, setData] = useState<ScreenData | null>(null);
  const [lost, setLost] = useState(false);
  const [qr, setQr] = useState('');
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const tick = async () => {
      try {
        const res = await fetch(`/api/kiosks/${code}/screen`, { cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const d = (await res.json()) as ScreenData;
        if (stop) return;
        setData(d);
        failures = 0;
        setLost(false);
      } catch {
        if (++failures >= 3) setLost(true);
      }
      timer = setTimeout(tick, 3000);
    };
    tick();
    const clock = setInterval(() => setNow(new Date()), 1000);
    setNow(new Date());
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [code]);

  useEffect(() => {
    if (!data?.orderUrl) return;
    QRCode.toString(data.orderUrl, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0B1030', light: '#FFFFFF' } }).then(setQr);
  }, [data?.orderUrl]);

  const k = data?.kiosk;
  const accepting = !!k?.accepting && !lost;

  return (
    <main className="grid h-dvh w-screen grid-cols-[minmax(0,5fr)_minmax(0,6fr)] overflow-hidden bg-paper text-ink [font-size:clamp(12px,1.05vw,22px)]">
      {/* Left: ordering */}
      <section className="flex flex-col bg-ink p-[3.2em] text-white">
        <Logo size={44} invert />
        <div className="mt-auto">
          {accepting ? (
            <>
              <h1 className="text-[3.6em] font-bold leading-[1.02]">Scan to print</h1>
              <p className="mt-[0.6em] text-[1.35em] text-white/65">Upload from your phone and pay with UPI.</p>
              <div className="mt-[1.8em] inline-block rounded-[1em] bg-white p-[1.3em]">
                <div className="size-[17em] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
              </div>
              <p className="mt-[1.2em] text-[1.15em] text-white/60">
                Or visit <span className="font-semibold text-white">{data ? new URL(data.orderUrl).host : ''}</span> and enter{' '}
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono font-semibold tracking-widest text-white">{code}</span>
              </p>
            </>
          ) : (
            <>
              <h1 className="text-[3.6em] font-bold leading-[1.02]">Not taking orders right now</h1>
              <p className="mt-[0.8em] text-[1.4em] text-white/65">
                {lost ? 'This screen lost its internet connection.' : k ? `${k.statusText}. ` : ''}
                {k?.queueLength ? 'Orders already paid will still print.' : 'Please check back soon.'}
              </p>
            </>
          )}
        </div>
        <div className="mt-auto flex gap-[2.2em] pt-[2em] text-[1.1em] text-white/70">
          {k ? (
            <>
              <span>
                B&W <strong className="text-white">{rupees(k.rates.rate_bw_paise)}</strong>/page
              </span>
              {k.rates.supports_colour ? (
                <span>
                  Colour <strong className="text-white">{rupees(k.rates.rate_colour_paise)}</strong>/page
                </span>
              ) : null}
              {k.rates.supports_duplex && k.rates.duplex_discount_pct > 0 ? (
                <span>
                  Both sides <strong className="text-white">{k.rates.duplex_discount_pct}% off</strong>
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      </section>

      {/* Right: queue */}
      <section className="flex flex-col p-[3.2em]">
        <header className="flex items-start justify-between">
          <div>
            <p className="text-[1.6em] font-semibold">{k?.name ?? ' '}</p>
            <p className="text-[1.1em] text-muted">{k?.location}</p>
          </div>
          <p className="font-display text-[2em] font-semibold tabular">
            {now?.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
          </p>
        </header>

        <div className="mt-[2.5em] rounded-[1em] bg-accent p-[2.2em] text-white">
          <p className="text-[1.05em] font-medium text-white/75">Now printing</p>
          {data?.nowPrinting ? (
            <div className="mt-[0.6em] flex items-end gap-[1em]">
              <span className="font-display text-[9em] font-bold leading-[0.85] tabular">{data.nowPrinting.token}</span>
              <div className="mb-[0.8em] flex-1">
                <p className="text-[1.3em] text-white/80 tabular">
                  Sheet {Math.min(data.nowPrinting.printed + 1, data.nowPrinting.sheets)} of {data.nowPrinting.sheets}
                </p>
                <div className="mt-[0.5em] h-[0.6em] overflow-hidden rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full bg-white transition-[width] duration-700"
                    style={{ width: `${Math.max(5, (data.nowPrinting.printed / data.nowPrinting.sheets) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-[0.6em] font-display text-[3em] font-semibold text-white/60">Printer is free</p>
          )}
        </div>

        <div className="mt-[1.6em] grid flex-1 grid-cols-2 gap-[1.6em]">
          <TokenList title="Up next" tokens={data?.upNext ?? []} empty="Nobody waiting" />
          <TokenList title="Ready to collect" tokens={data?.ready ?? []} empty="None yet" highlight />
        </div>

        <footer className="mt-[1.6em] flex items-center justify-between text-[1.05em] text-muted">
          <span className="inline-flex items-center gap-2">
            <span className={`size-[0.7em] rounded-full ${accepting ? 'bg-ok' : 'bg-warn'}`} />
            {lost ? 'Reconnecting…' : k?.statusText ?? 'Connecting…'}
          </span>
          <span>Pages that fail to print are refunded</span>
        </footer>
      </section>
    </main>
  );
}

function TokenList({ title, tokens, empty, highlight }: { title: string; tokens: number[]; empty: string; highlight?: boolean }) {
  return (
    <div className={`rounded-[1em] p-[2em] ${highlight ? 'bg-ok-soft ring-1 ring-ok/20' : 'bg-white ring-1 ring-line'}`}>
      <p className={`text-[1.05em] font-medium ${highlight ? 'text-ok' : 'text-muted'}`}>{title}</p>
      {tokens.length ? (
        <ul className="mt-[0.8em] flex flex-wrap gap-x-[0.9em] gap-y-[0.3em]">
          {tokens.map((t) => (
            <li key={t} className={`font-display text-[3.6em] font-bold tabular ${highlight ? 'text-ok' : ''}`}>
              {t}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-[0.8em] text-[1.4em] text-faint">{empty}</p>
      )}
    </div>
  );
}
