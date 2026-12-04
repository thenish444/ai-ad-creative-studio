import fs from 'fs';
import { getProject, newId, projectDir, saveProject } from '@/lib/db';
import { fetchImage, importProduct } from '@/lib/importer';
import path from 'path';
import { checkQuota, HostedError, withUser } from '@/lib/hosted';

export const POST = withUser(async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  if (!url) return Response.json({ error: 'Paste a product page URL.' }, { status: 400 });
  try {
    await checkQuota();
    const info = await importProduct(url);
    p.brief = { ...p.brief, productUrl: url, product: p.brief.product && p.brief.product !== p.name ? p.brief.product : info.title, brand: p.brief.brand || info.brand || '', details: p.brief.details || [info.description, info.price ? `Price: ${info.price}` : ''].filter(Boolean).join('\n') };
    let added = 0;
    for (const src of info.images) {
      if (p.assets.filter((a) => a.kind === 'product').length >= 12) break;
      const img = await fetchImage(src);
      if (!img) continue;
      const id = newId(5);
      const ext = img.mime.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
      const file = `in-${id}.${ext}`;
      fs.writeFileSync(path.join(projectDir(p.id), file), img.data);
      p.assets.push({ id, kind: 'product', file, name: decodeURIComponent(src.split('/').pop()?.split('?')[0] || file).slice(0, 80), mime: img.mime, size: img.data.length });
      added++;
    }
    saveProject(p);
    return Response.json({ ok: true, title: info.title, images: added });
  } catch (e) {
    if (e instanceof HostedError) return Response.json({ error: e.message }, { status: e.status });
    return Response.json({ error: `Couldn't read that page: ${(e as Error).message}` }, { status: 400 });
  }
});
