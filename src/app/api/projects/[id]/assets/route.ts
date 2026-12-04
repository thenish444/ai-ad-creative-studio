import fs from 'fs';
import path from 'path';
import { getProject, newId, projectDir, saveProject } from '@/lib/db';
import type { Asset } from '@/lib/types';
import { checkQuota, HostedError, withUser } from '@/lib/hosted';

type Ctx = { params: Promise<{ id: string }> };
const LIMITS = { product: 12, logo: 1, reference: 3 };

export const POST = withUser(async function POST(req: Request, ctx: Ctx) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const kind = String(form?.get('kind') || 'product') as Asset['kind'];
  if (!(kind in LIMITS)) return Response.json({ error: 'Unknown file type.' }, { status: 400 });
  const files = (form?.getAll('file') || []).filter((f): f is File => f instanceof File);
  if (!files.length) return Response.json({ error: 'Choose a file.' }, { status: 400 });
  try { await checkQuota(files.reduce((a, f) => a + f.size, 0)); } catch (e) { if (e instanceof HostedError) return Response.json({ error: e.message }, { status: e.status }); throw e; }
  const errors: string[] = [];
  for (const f of files) {
    const ext0 = path.extname(f.name).toLowerCase();
    const isVideo = f.type.startsWith('video/') || ['.mp4', '.mov', '.webm', '.m4v'].includes(ext0);
    const isImage = f.type.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.webp'].includes(ext0);
    if (kind === 'reference' ? !isVideo : !isImage) { errors.push(`${f.name}: ${kind === 'reference' ? 'use an MP4 or MOV video' : 'use a JPG, PNG or WebP image'}.`); continue; }
    if (f.size > (isVideo ? 200 : 25) * 1024 * 1024) { errors.push(`${f.name} is too large (max ${isVideo ? 200 : 25} MB).`); continue; }
    if (p.assets.filter((a) => a.kind === kind).length >= LIMITS[kind]) {
      if (kind === 'logo') p.assets = p.assets.filter((a) => a.kind !== 'logo');
      else { errors.push(`Up to ${LIMITS[kind]} ${kind} files.`); break; }
    }
    const id = newId(5);
    const ext = (path.extname(f.name) || (isVideo ? '.mp4' : '.jpg')).toLowerCase().replace(/[^.a-z0-9]/g, '');
    const file = `in-${id}${ext}`;
    fs.writeFileSync(path.join(projectDir(p.id), file), Buffer.from(await f.arrayBuffer()));
    const mime = f.type && f.type !== 'application/octet-stream' ? f.type : ({ '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4', '.png': 'image/png', '.webp': 'image/webp' } as Record<string, string>)[ext] || (isVideo ? 'video/mp4' : 'image/jpeg');
    p.assets.push({ id, kind, file, name: f.name.slice(0, 120), mime, size: f.size });
  }
  saveProject(p);
  return Response.json({ ok: true, errors });
});

export const DELETE = withUser(async function DELETE(req: Request, ctx: Ctx) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const id = new URL(req.url).searchParams.get('asset');
  const a = p.assets.find((x) => x.id === id);
  if (a) fs.rmSync(path.join(projectDir(p.id), a.file), { force: true });
  p.assets = p.assets.filter((x) => x.id !== id);
  saveProject(p);
  return Response.json({ ok: true });
});
