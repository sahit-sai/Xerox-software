import { describe, expect, it } from 'vitest';
import { parsePageRange, quote, refundFor, MIN_ORDER_PAISE } from './pricing';

const rates = { rate_bw_paise: 200, rate_colour_paise: 1000, duplex_discount_pct: 10, supports_colour: true, supports_duplex: true };

describe('quote', () => {
  it('prices black and white single-sided', () => {
    const q = quote(rates, { pages: 5, copies: 2, colour: false, duplex: false });
    expect(q).toMatchObject({ sides: 10, sheets: 10, subtotalPaise: 2000, discountPaise: 0, totalPaise: 2000 });
  });
  it('prices duplex with discount and fewer sheets', () => {
    const q = quote(rates, { pages: 5, copies: 2, colour: false, duplex: true });
    expect(q).toMatchObject({ sides: 10, sheets: 6, subtotalPaise: 2000, discountPaise: 200, totalPaise: 1800 });
  });
  it('ignores colour and duplex the kiosk cannot do', () => {
    const q = quote({ ...rates, supports_colour: false, supports_duplex: false }, { pages: 4, copies: 1, colour: true, duplex: true });
    expect(q).toMatchObject({ ratePaise: 200, sheets: 4, totalPaise: 800 });
  });
  it('does not discount a single page duplex', () => {
    expect(quote(rates, { pages: 1, copies: 3, colour: true, duplex: true })).toMatchObject({ sheets: 3, discountPaise: 0, totalPaise: 3000 });
  });
  it('applies the minimum order and clamps copies', () => {
    expect(quote({ ...rates, rate_bw_paise: 50 }, { pages: 1, copies: 1, colour: false, duplex: false }).totalPaise).toBe(MIN_ORDER_PAISE);
    expect(quote(rates, { pages: 1, copies: 999, colour: false, duplex: false }).copies).toBe(50);
  });
});

describe('parsePageRange', () => {
  it('treats empty as all pages', () => {
    expect(parsePageRange('', 7)).toEqual({ ok: true, range: null, pages: 7 });
  });
  it('normalises and dedupes', () => {
    expect(parsePageRange(' 5, 1-3 ,2, 4', 10)).toEqual({ ok: true, range: '1-5', pages: 5 });
    expect(parsePageRange('8,1,3-4', 10)).toEqual({ ok: true, range: '1,3-4,8', pages: 4 });
  });
  it('collapses a full selection to all pages', () => {
    expect(parsePageRange('1-3', 3)).toEqual({ ok: true, range: null, pages: 3 });
  });
  it('rejects bad input', () => {
    expect(parsePageRange('0', 3).ok).toBe(false);
    expect(parsePageRange('4', 3).ok).toBe(false);
    expect(parsePageRange('3-1', 3).ok).toBe(false);
    expect(parsePageRange('a', 3).ok).toBe(false);
    expect(parsePageRange('1--2', 3).ok).toBe(false);
  });
});

describe('refundFor', () => {
  it('refunds unprinted sheets proportionally', () => {
    expect(refundFor(1800, 6, 0)).toBe(1800);
    expect(refundFor(1800, 6, 2)).toBe(1200);
    expect(refundFor(1800, 6, 6)).toBe(0);
    expect(refundFor(1800, 6, 9)).toBe(0);
  });
});
