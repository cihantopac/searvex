import { describe, expect, it } from 'vitest';
import { amountOf, contactMismatch, priceDifference, pricesOf } from '../../src/analyze/facts.js';

describe('contact links', () => {
  const m = (href: string, text: string) => contactMismatch({ href, text });
  it('compares numbers the way people do', () => {
    expect(m('tel:+905551234567', '0555 123 45 67')).toBeNull();
    expect(m('tel:+905551234567', 'Call +90 (555) 123-45-67')).toBeNull();
    expect(m('tel:+905551234567', '0555 123 45 76')).toEqual({ shows: '0555 123 45 76', leads: '+905551234567' });
  });
  it('says nothing when there is nothing to compare', () => {
    expect(m('tel:+905551234567', 'Call us')).toBeNull();
    expect(m('tel:4441234', '444 1 234')).toBeNull();
    expect(m('tel:+905551234567', '0555 123 45 67 / 0555 123 45 68')).toBeNull();
    expect(m('tel:+902121234567', '0212 123 45 99 ext 12')).toBeNull();
    expect(m('/contact', '0555 123 45 76')).toBeNull();
  });
  it('compares e-mail addresses without the subject', () => {
    expect(m('mailto:Info@shop.example?subject=Hello', 'info@shop.example')).toBeNull();
    expect(m('mailto:old@shop.example', 'info@shop.example')).toEqual({ shows: 'info@shop.example', leads: 'old@shop.example' });
    expect(m('mailto:info@shop.example', 'Write to us')).toBeNull();
    expect(m('mailto:%69nfo@shop.example', 'info@shop.example')).toBeNull();
  });
});

describe('prices', () => {
  it('reads one amount in several spellings', () => {
    for (const s of ['1.299,00', '1,299.00', '1 299', '1299', '1.299']) expect(amountOf(s), s).toBe(129900);
    expect(amountOf('9,5')).toBe(950);
    expect(amountOf('12.34.56')).toBeNull();
  });
  it('finds amounts by currency, on either side of the number', () => {
    expect(pricesOf('Aylık 299 TL, yıllık 2.990 ₺ (%20 indirim)').get('TRY')!.sort()).toEqual([299000, 29900].sort());
    expect(pricesOf('$19 per month, 190 USD per year').get('USD')!.sort()).toEqual([1900, 19000].sort());
    expect(pricesOf('Since 2019 we made 300 films').size).toBe(0);
  });
  const p = (...n: number[]) => new Map([['TRY', n]]);
  it('tells a stale price from another page', () => {
    expect(priceDifference(p(100, 200, 300), p(100, 250, 300))).toEqual({ currency: 'TRY', a: 200, b: 250 });
    expect(priceDifference(p(100, 200, 300), p(300, 200, 100))).toBeNull();
    // Other goods, another number of prices, another currency: no mistake.
    expect(priceDifference(p(100, 200, 300), p(400, 500, 300))).toBeNull();
    expect(priceDifference(p(100, 200), p(100, 200, 300))).toBeNull();
    expect(priceDifference(p(100, 200), new Map([['EUR', [100, 250]]]))).toBeNull();
  });
});
