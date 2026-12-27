/**
 * Facts that contradict each other: a phone number or address that dials or writes to another one than the page shows,
 * and prices that differ between the language versions of one page. Both compare what the site itself says, so no
 * outside source is needed and nothing is guessed.
 */
import { normalizeUrl } from '../core/url.js';
import type { LinkInfo } from '../extract/html.js';
import { factsOf, mainTextOf, type SiteContext } from './context.js';
import type { FindingSink } from '../rules/engine.js';

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** Digits of a number as people compare it: the last nine, so +90 555…, 0555… and 555… are one number. */
const tail = (s: string) => s.replace(/\D/g, '').slice(-9);

/** What a contact link shows and where it leads, when the two are different; null when they agree or cannot be compared. */
export function contactMismatch(link: Pick<LinkInfo, 'href' | 'text'>): { shows: string; leads: string } | null {
  const scheme = /^(tel|mailto):/i.exec(link.href)?.[1]?.toLowerCase();
  if (!scheme) return null;
  let target = link.href.slice(scheme.length + 1).split('?')[0]!;
  try {
    target = decodeURIComponent(target);
  } catch {
    // Not percent-encoded; compare it as written.
  }
  if (scheme === 'mailto') {
    const shown: string[] = link.text.match(EMAIL) ?? [];
    const to: string[] = target.toLowerCase().match(EMAIL) ?? [];
    if (shown.length !== 1 || !to.length || to.includes(shown[0]!.toLowerCase())) return null;
    return { shows: shown[0]!, leads: to[0]! };
  }
  // Exactly one number in the text, written with digits (not "0850 PIZZA"), and long enough to be a full one.
  const shown = link.text.match(/\+?\(?\d[\d\s().\/-]{7,}\d/g) ?? [];
  if (shown.length !== 1 || /ext|dahili|x\d/i.test(link.text)) return null;
  // More digits than one number has: two numbers in one link.
  if (shown[0]!.replace(/\D/g, '').length > 14) return null;
  const a = tail(shown[0]!);
  const b = tail(target);
  if (a.length < 9 || b.length < 9 || a === b) return null;
  return { shows: shown[0]!.trim(), leads: target };
}

const CURRENCY: Array<[string, string]> = [['TRY', '₺|TL|TRY'], ['EUR', '€|EUR'], ['USD', 'US\\$|\\$|USD'], ['GBP', '£|GBP']];

/** "1.299,00", "1,299.00", "1 299" and "1299" are one amount. */
export function amountOf(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0\u202f']/g, '');
  const decimal = /[.,](\d{1,2})$/.exec(s);
  const cents = decimal ? decimal[1]!.padEnd(2, '0') : '00';
  if (decimal) s = s.slice(0, -decimal[0].length);
  if (!/^\d{1,3}(?:[.,]\d{3})*$|^\d+$/.test(s)) return null;
  return Number(s.replace(/[.,]/g, '')) * 100 + Number(cents);
}

/** Every price of a text by currency, in reading order, in cents. */
export function pricesOf(text: string): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const number = '\\d{1,3}(?:[.,\\s\\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
  for (const [code, sign] of CURRENCY) {
    const re = new RegExp(`(?:${sign})\\s?(${number})(?![\\d%])|(?<![\\d.,])(${number})\\s?(?:${sign})(?![\\p{L}\\d])`, 'gu');
    const found = [...text.matchAll(re)].map((m) => amountOf((m[1] ?? m[2])!)).filter((n): n is number => n !== null);
    if (found.length) out.set(code, found);
  }
  return out;
}

/**
 * The amounts two language versions disagree on. Only pages of the same build are compared: as many prices in the
 * currency on both, at least half of them equal. A page that sells other things elsewhere is no mistake.
 */
export function priceDifference(a: Map<string, number[]>, b: Map<string, number[]>): { currency: string; a: number; b: number } | null {
  for (const [currency, one] of a) {
    const two = b.get(currency);
    if (!two || two.length !== one.length || one.length < 2 || one.length > 60) continue;
    const x = [...one].sort((m, n) => m - n);
    const y = [...two].sort((m, n) => m - n);
    const left = [...x];
    const right: number[] = [];
    for (const v of y) {
      const i = left.indexOf(v);
      if (i >= 0) left.splice(i, 1);
      else right.push(v);
    }
    if (left.length && left.length <= x.length / 2) return { currency, a: left[0]!, b: right[0]! };
  }
  return null;
}

const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2).replace(/\.00$/, '')} ${currency}`;

export function runFactChecks(ctx: SiteContext, sink: FindingSink): void {
  const compared = new Set<string>();
  for (const p of ctx.htmlPages) {
    const f = factsOf(p);
    if (!f || p.status !== 200) continue;
    for (const link of f.links) {
      const m = contactMismatch(link);
      if (m) sink.emit('links.contact-mismatch', { url: p.url, observed: `shows ${m.shows}, but the link leads to ${m.leads}` });
    }
    const self = normalizeUrl(p.url);
    for (const h of f.hreflang) {
      const target = normalizeUrl(h.href);
      const other = target && target !== self ? ctx.byUrl.get(target) : undefined;
      const g = other && other.status === 200 && !other.redirects.length ? factsOf(other) : undefined;
      if (!other || !g || f.lang === g.lang) continue;
      const pair = [p.url, other.url].sort().join(' ');
      if (compared.has(pair)) continue;
      compared.add(pair);
      const d = priceDifference(pricesOf(mainTextOf(ctx, f)), pricesOf(mainTextOf(ctx, g)));
      if (d) sink.emit('content.price-differs', { url: p.url, observed: `${money(d.a, d.currency)} here, ${money(d.b, d.currency)} on ${other.url}` });
    }
  }
}
