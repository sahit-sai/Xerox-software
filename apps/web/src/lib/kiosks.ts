import 'server-only';
import { db } from './db';
import type { KioskRow, PrinterState, PublicKiosk } from './types';
import { HttpError } from './http';

export const ONLINE_WINDOW_MS = 60_000;

export const PRINTER_TEXT: Record<PrinterState, string> = {
  ready: 'Ready to print',
  printing: 'Printing',
  paper_out: 'Out of paper',
  jam: 'Paper jam',
  offline: 'Printer offline',
  error: 'Printer needs attention',
  unknown: 'Starting up',
};

export function isOnline(k: Pick<KioskRow, 'last_seen_at'>, now = Date.now()) {
  return !!k.last_seen_at && now - new Date(k.last_seen_at).getTime() < ONLINE_WINDOW_MS;
}

export function kioskAvailability(k: KioskRow): { accepting: boolean; statusText: string } {
  if (!k.enabled) return { accepting: false, statusText: 'Closed for now' };
  if (!isOnline(k)) return { accepting: false, statusText: 'Kiosk offline' };
  if (k.printer_state === 'ready' || k.printer_state === 'printing') {
    if (k.paper_level <= 0) return { accepting: false, statusText: 'Out of paper' };
    return { accepting: true, statusText: PRINTER_TEXT[k.printer_state] };
  }
  return { accepting: false, statusText: PRINTER_TEXT[k.printer_state] };
}

export async function getKioskByCode(code: string): Promise<KioskRow | null> {
  const clean = code.toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(clean)) return null;
  const [k] = await db()<KioskRow[]>`select * from kiosks where code = ${clean}`;
  return k ?? null;
}

export async function requireKiosk(code: string): Promise<KioskRow> {
  const k = await getKioskByCode(code);
  if (!k) throw new HttpError(404, 'We could not find this kiosk. Check the code on the screen.');
  return k;
}

export async function queueLength(kioskId: string): Promise<number> {
  const [r] = await db()<{ n: number }[]>`
    select count(*)::int as n from orders where kiosk_id = ${kioskId} and status in ('queued','printing')`;
  return r.n;
}

export async function publicKiosk(k: KioskRow): Promise<PublicKiosk> {
  const { accepting, statusText } = kioskAvailability(k);
  return {
    code: k.code,
    name: k.name,
    location: k.location,
    rates: {
      rate_bw_paise: k.rate_bw_paise,
      rate_colour_paise: k.rate_colour_paise,
      duplex_discount_pct: k.duplex_discount_pct,
      supports_colour: k.supports_colour,
      supports_duplex: k.supports_duplex,
    },
    online: isOnline(k),
    accepting,
    statusText,
    queueLength: await queueLength(k.id),
    paperLevel: k.paper_level,
  };
}

export function generateKioskCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return s;
}
