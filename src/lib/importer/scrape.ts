import type { Product } from './product';
import { absolutize, availabilityFrom, currencyFrom, decodeEntities, getText, parsePrice, pool, priceAndSale, stripHtml } from './common';

type Rec = Record<string, unknown>;

/** Collect product URLs from robots.txt sitemaps and common sitemap locations. */
export async function productUrls(base: string, pattern?: string, max = 1000): Promise<string[]> {
  const robots = await getText(`${base}/robots.txt`, 'text/plain');
  const disallow = robots.ok ? robotsDisallow(robots.text) : [];
  const fromRobots = robots.ok ? [...robots.text.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => m[1]) : [];
  const queue = [...new Set([...fromRobots, `${base}/sitemap.xml`, `${base}/sitemap_index.xml`, `${base}/product-sitemap.xml`])];
  const seen = new Set<string>();
  const urls = new Set<string>();
  const re = pattern ? new RegExp(pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'), 'i') : /\/(products?|p|item|shop)\/[^/?#]+/i;
  while (queue.length && seen.size < 60 && urls.size < max) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    const r = await getText(sm, 'application/xml,text/xml');
    if (!r.ok) continue;
    const locs = [...r.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1]));
    if (/<sitemapindex/i.test(r.text)) {
      // Visit product sitemaps first.
      locs.sort((a, b) => Number(/product/i.test(b)) - Number(/product/i.test(a)));
      queue.push(...locs);
    } else {
      for (const u of locs) {
        if (urls.size >= max) break;
        const path = new URL(u).pathname;
        if (re.test(u) && !disallow.some((d) => path.startsWith(d))) urls.add(u);
      }
    }
  }
  return [...urls];
}

function robotsDisallow(txt: string): string[] {
  const out: string[] = [];
  let applies = false;
  for (const line of txt.split(/\r?\n/)) {
    const [k, ...rest] = line.split(':');
    const v = rest.join(':').trim();
    if (/^user-agent$/i.test(k.trim())) applies = v === '*';
    else if (applies && /^disallow$/i.test(k.trim()) && v) out.push(v.replace(/\*.*$/, ''));
  }
  return out;
}

function jsonLdBlocks(html: string): Rec[] {
  const out: Rec[] = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1].trim());
      const push = (x: unknown) => { if (Array.isArray(x)) x.forEach(push); else if (x && typeof x === 'object') { out.push(x as Rec); if ((x as Rec)['@graph']) push((x as Rec)['@graph']); } };
      push(j);
    } catch { /* invalid JSON-LD */ }
  }
  return out;
}

const isType = (o: Rec, t: string) => ([] as unknown[]).concat(o['@type']).some((x) => String(x).toLowerCase() === t);
const str = (v: unknown): string | undefined => {
  if (v === undefined || v === null) return undefined;
  if (Array.isArray(v)) return str(v[0]);
  if (typeof v === 'object') return str((v as Rec).name ?? (v as Rec).url ?? (v as Rec)['@id']);
  const s = String(v).trim();
  return s || undefined;
};
const meta = (html: string, prop: string) => {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i'))
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, 'i'));
  return m ? decodeEntities(m[1]) : undefined;
};

/** Read products from one page: schema.org Product / ProductGroup JSON-LD, with Open Graph as a fallback. */
export function productsFromHtml(html: string, url: string, fallbackCurrency?: string): Product[] {
  const blocks = jsonLdBlocks(html);
  const out: Product[] = [];
  const fromNode = (p: Rec, group?: Rec): Product | null => {
    const offersRaw = ([] as unknown[]).concat(p.offers ?? group?.offers ?? []).flatMap((o) => (o && typeof o === 'object' && (o as Rec).offers ? ([] as unknown[]).concat((o as Rec).offers) : [o])) as Rec[];
    const offer = offersRaw[0] || {};
    const spec = ([] as unknown[]).concat(offer.priceSpecification ?? []) as Rec[];
    const listPrice = spec.find((s) => /ListPrice|StrikethroughPrice/i.test(String(s.priceType)));
    const current = parsePrice(offer.price ?? offer.lowPrice ?? spec[0]?.price);
    const regular = parsePrice(listPrice?.price);
    const images = ([] as unknown[]).concat(p.image ?? group?.image ?? []).map((i) => absolutize(str(i), url)).filter(Boolean) as string[];
    const title = str(p.name) || str(group?.name);
    if (!title) return null;
    return {
      id: str(p.sku) || str(p.productID) || str(p.gtin13) || str(offer.sku) || new URL(str(p.url) || str(offer.url) || url).pathname.replace(/\/+$/, '').split('/').pop() || url,
      item_group_id: group ? str(group.productGroupID) || str(group.sku) : undefined,
      title: stripHtml(title),
      description: stripHtml(str(p.description) || str(group?.description)),
      link: absolutize(str(offer.url) || str(p.url), url) || url,
      image_link: images[0],
      additional_image_links: images.slice(1, 11),
      ...priceAndSale(regular, current),
      currency: str(offer.priceCurrency) || str(spec[0]?.priceCurrency) || fallbackCurrency,
      availability: availabilityFrom(offer.availability),
      condition: /used/i.test(String(offer.itemCondition)) ? 'used' : /refurb/i.test(String(offer.itemCondition)) ? 'refurbished' : 'new',
      brand: str(p.brand) || str(group?.brand),
      gtin: str(p.gtin13) || str(p.gtin12) || str(p.gtin14) || str(p.gtin8) || str(p.gtin),
      mpn: str(p.mpn) || str(p.sku),
      color: str(p.color),
      size: str(p.size),
      material: str(p.material),
      product_type: str(p.category),
    };
  };
  for (const b of blocks) {
    if (isType(b, 'productgroup') && Array.isArray(b.hasVariant)) {
      for (const v of b.hasVariant as Rec[]) { const x = fromNode(v, b); if (x) out.push(x); }
    } else if (isType(b, 'product')) {
      const x = fromNode(b);
      if (x) out.push(x);
    }
  }
  if (out.length) return out;
  const title = meta(html, 'og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1];
  const priceRaw = meta(html, 'product:price:amount') || meta(html, 'og:price:amount');
  if (!title || !priceRaw) return [];
  return [{
    id: new URL(url).pathname.replace(/\/+$/, '').split('/').pop() || url,
    title: decodeEntities(title.trim()),
    description: meta(html, 'og:description') || meta(html, 'description'),
    link: url,
    image_link: absolutize(meta(html, 'og:image'), url),
    price: parsePrice(priceRaw),
    currency: meta(html, 'product:price:currency') || currencyFrom(priceRaw) || fallbackCurrency,
    availability: availabilityFrom(meta(html, 'product:availability') || 'in stock'),
    condition: 'new',
    brand: meta(html, 'product:brand') || meta(html, 'og:site_name'),
  }];
}

export async function scrapeSite(base: string, opts: { pattern?: string; max?: number; currency?: string }, onProgress?: (done: number, total: number) => void): Promise<Product[]> {
  const urls = await productUrls(base, opts.pattern, opts.max ?? 500);
  if (!urls.length) throw new Error('No product pages found in the sitemap. Set a URL pattern such as /products/ or use a feed link.');
  let done = 0;
  const pages = await pool(urls, 4, async (u) => {
    const r = await getText(u, 'text/html');
    await new Promise((res) => setTimeout(res, 250)); // be polite
    onProgress?.(++done, urls.length);
    return r.ok ? productsFromHtml(r.text, u, opts.currency) : [];
  });
  const products = pages.flat();
  if (!products.length) throw new Error('Product pages were found but none had product data (schema.org Product or Open Graph price tags).');
  return products;
}
