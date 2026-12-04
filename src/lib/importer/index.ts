import { getText, stripHtml, absolutize, UA } from './common';
import { productsFromHtml } from './scrape';
import { safeFetch } from '../hosted';

export type Imported = { title: string; brand?: string; description: string; price?: string; images: string[] };

/** Read product name, description, price and photos from a product page (schema.org data, or Shopify's .json). */
export async function importProduct(url: string): Promise<Imported> {
  const u = /^https?:\/\//.test(url) ? url : `https://${url}`;
  const page = await getText(u, 'text/html');
  if (!page.ok) throw new Error(`The page returned HTTP ${page.status}.`);
  const found = productsFromHtml(page.text, page.url || u)[0];
  let images = [found?.image_link, ...(found?.additional_image_links || [])].filter(Boolean) as string[];
  let description = found?.description || '';
  let title = found?.title || '';
  let brand = found?.brand;
  if (/\/products\/[^/?#]+/.test(u)) {
    const j = await getText(u.replace(/[?#].*$/, '').replace(/\/$/, '') + '.json', 'application/json');
    if (j.ok) {
      try {
        const p = JSON.parse(j.text).product;
        title ||= p.title; brand ||= p.vendor;
        description = description || stripHtml(p.body_html);
        images = [...new Set([...images, ...(p.images || []).map((i: { src: string }) => absolutize(i.src, u)!)])];
      } catch { /* not Shopify */ }
    }
  }
  if (!title) throw new Error('No product data found on that page. Upload photos and type the details instead.');
  const cur = found?.currency;
  const price = found?.sale_price ?? found?.price;
  return { title, brand, description: description.slice(0, 1500), price: price ? `${cur ? cur + ' ' : ''}${price}` : undefined, images: images.slice(0, 6) };
}

export async function fetchImage(url: string): Promise<{ data: Buffer; mime: string } | null> {
  try {
    const res = await safeFetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return null;
    const mime = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
    if (!mime.startsWith('image/')) return null;
    return { data: Buffer.from(await res.arrayBuffer()), mime };
  } catch { return null; }
}
