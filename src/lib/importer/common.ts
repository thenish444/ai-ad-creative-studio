import type { Product } from './product';
import { HostedError, safeFetch } from '../hosted';

export const UA = 'Mozilla/5.0 (compatible; ProductFeedOptimizer/1.0; +https://github.com/thenish444/product-feed-optimizer)';

export async function get(url: string, accept = '*/*', timeoutMs = 30_000): Promise<Response> {
  const res = await safeFetch(url, { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
  return res;
}

export async function getText(url: string, accept?: string): Promise<{ ok: boolean; status: number; text: string; type: string; url: string }> {
  try {
    const res = await get(url, accept);
    return { ok: res.ok, status: res.status, text: await res.text(), type: res.headers.get('content-type') || '', url: res.url };
  } catch (e) {
    if (e instanceof HostedError) throw e;
    return { ok: false, status: 0, text: (e as Error).message, type: '', url };
  }
}

export function origin(url: string): string {
  const u = new URL(/^https?:\/\//.test(url) ? url : `https://${url}`);
  return u.origin;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', trade: '™', reg: '®', copy: '©', rupee: '₹' };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML → plain text with sensible spacing. */
export function stripHtml(html?: string): string {
  if (!html) return '';
  return decodeEntities(html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|li|h[1-6]|div)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/•\s*\n\s*/g, '• ').replace(/\n{2,}/g, '\n').trim();
}

/** Parse "₹1,999.00", "1.999,00 EUR", "19.99" etc. */
export function parsePrice(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  let s = String(v).replace(/[^\d.,-]/g, '');
  if (!s) return undefined;
  if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

/** Pull a currency code out of "1999 INR" or a symbol. */
export function currencyFrom(v: unknown): string | undefined {
  const s = String(v ?? '');
  const code = s.match(/\b([A-Z]{3})\b/)?.[1];
  if (code) return code;
  if (s.includes('₹')) return 'INR';
  if (s.includes('€')) return 'EUR';
  if (s.includes('£')) return 'GBP';
  if (s.includes('$')) return 'USD';
  return undefined;
}

export function availabilityFrom(v: unknown): Product['availability'] {
  const s = String(v ?? '').toLowerCase().replace(/^https?:\/\/schema\.org\//, '').replace(/[_\s-]/g, '');
  if (/outofstock|soldout|discontinued|false|^0$/.test(s)) return 'out of stock';
  if (/preorder/.test(s)) return 'preorder';
  if (/backorder/.test(s)) return 'backorder';
  return 'in stock';
}

export function absolutize(u: string | undefined, base: string): string | undefined {
  if (!u) return undefined;
  try { return new URL(u.startsWith('//') ? `https:${u}` : u, base).toString(); } catch { return undefined; }
}

/** Keep sale logic consistent: price is the regular price; sale_price only when lower. */
export function priceAndSale(regular?: number, current?: number): { price?: number; sale_price?: number } {
  if (regular && current && current < regular) return { price: regular, sale_price: current };
  return { price: current ?? regular };
}

export async function pool<T, R>(items: T[], size: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n], n); }
  }));
  return out;
}
