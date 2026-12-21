/** Pricing and page maths. Pure functions, shared by server and browser. */

export interface Rates {
  rate_bw_paise: number;
  rate_colour_paise: number;
  duplex_discount_pct: number;
  supports_colour: boolean;
  supports_duplex: boolean;
}

export interface PrintOptions {
  pages: number;
  copies: number;
  colour: boolean;
  duplex: boolean;
}

export interface Quote {
  pages: number;
  copies: number;
  sides: number;
  sheets: number;
  ratePaise: number;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
}

export const MIN_ORDER_PAISE = 100; // Razorpay's minimum charge is ₹1.
export const MAX_COPIES = 50;

export function quote(rates: Rates, opts: PrintOptions): Quote {
  const pages = Math.max(0, Math.floor(opts.pages));
  const copies = Math.min(MAX_COPIES, Math.max(1, Math.floor(opts.copies)));
  const colour = opts.colour && rates.supports_colour;
  const duplex = opts.duplex && rates.supports_duplex && pages > 1;
  const sides = pages * copies;
  const sheets = duplex ? Math.ceil(pages / 2) * copies : sides;
  const ratePaise = colour ? rates.rate_colour_paise : rates.rate_bw_paise;
  const subtotalPaise = sides * ratePaise;
  const discountPaise = duplex ? Math.round((subtotalPaise * rates.duplex_discount_pct) / 100) : 0;
  const totalPaise = sides === 0 ? 0 : Math.max(MIN_ORDER_PAISE, subtotalPaise - discountPaise);
  return { pages, copies, sides, sheets, ratePaise, subtotalPaise, discountPaise, totalPaise };
}

/** Refund owed when only some sheets came out of the printer. */
export function refundFor(amountPaise: number, totalSheets: number, printedSheets: number): number {
  if (totalSheets <= 0) return amountPaise;
  const unprinted = Math.max(0, totalSheets - Math.max(0, printedSheets));
  return Math.min(amountPaise, Math.round((amountPaise * unprinted) / totalSheets));
}

export function rupees(paise: number): string {
  const r = paise / 100;
  return '₹' + (Number.isInteger(r) ? r.toString() : r.toFixed(2));
}

/**
 * Parse a page selection like "1-3, 5, 8-10" against a document's page count.
 * Returns the normalised string and the number of pages it covers, or an error.
 * An empty selection means every page.
 */
export function parsePageRange(
  input: string | null | undefined,
  pageCount: number,
): { ok: true; range: string | null; pages: number } | { ok: false; error: string } {
  const raw = (input ?? '').replace(/\s+/g, '');
  if (!raw) return { ok: true, range: null, pages: pageCount };
  if (!/^[0-9,-]+$/.test(raw)) return { ok: false, error: 'Use numbers, commas and dashes, like 1-3, 5' };
  const picked = new Set<number>();
  for (const part of raw.split(',')) {
    if (!part) continue;
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) return { ok: false, error: `"${part}" is not a page or range` };
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < 1) return { ok: false, error: 'Pages start at 1' };
    if (a > b) return { ok: false, error: `"${part}" goes backwards` };
    if (b > pageCount) return { ok: false, error: `This file has ${pageCount} page${pageCount === 1 ? '' : 's'}` };
    for (let i = a; i <= b; i++) picked.add(i);
  }
  if (picked.size === 0) return { ok: false, error: 'Choose at least one page' };
  if (picked.size === pageCount) return { ok: true, range: null, pages: pageCount };
  // Normalise to compact ranges, in order.
  const sorted = [...picked].sort((x, y) => x - y);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const n of sorted.slice(1).concat([Infinity])) {
    if (n === prev + 1) {
      prev = n;
      continue;
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = prev = n;
  }
  return { ok: true, range: parts.join(','), pages: sorted.length };
}
