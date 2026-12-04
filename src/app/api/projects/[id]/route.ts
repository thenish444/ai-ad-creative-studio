import { deleteProject, getProject, listGenerations, saveProject, EMPTY_BRIEF } from '@/lib/db';
import { providerStatus } from '@/lib/providers/catalog';
import type { Brief, Concept } from '@/lib/types';
import { withUser } from '@/lib/hosted';

export const dynamic = 'force-dynamic';
type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser(async function GET(_req: Request, ctx: Ctx) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  return Response.json({ project: p, generations: listGenerations(p.id), providers: providerStatus() }, { headers: { 'Cache-Control': 'no-store' } });
});

const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);

export const PATCH = withUser(async function PATCH(req: Request, ctx: Ctx) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { name?: string; brief?: Partial<Brief>; concepts?: Concept[] };
  if (body.name) p.name = clip(body.name, 80);
  if (body.brief) {
    const b = { ...p.brief };
    for (const k of Object.keys(EMPTY_BRIEF) as (keyof Brief)[]) if (k in body.brief) (b as Record<string, unknown>)[k] = clip(body.brief[k], k === 'details' || k === 'referenceNotes' ? 4000 : 400);
    if (body.brief.referenceNotes !== undefined) b.referenceNotes = clip(body.brief.referenceNotes, 4000);
    if (!['9:16', '1:1', '4:5', '16:9'].includes(b.aspect)) b.aspect = '9:16';
    p.brief = b;
  }
  if (Array.isArray(body.concepts)) {
    p.concepts = body.concepts.slice(0, 12).map((c) => ({
      id: clip(c.id, 20) || Math.random().toString(36).slice(2, 10), angle: clip(c.angle, 80), hook: clip(c.hook, 400), storyline: clip(c.storyline, 1200),
      headline: clip(c.headline, 80), source: c.source === 'ai' ? 'ai' : 'user',
      scenes: (c.scenes || []).slice(0, 8).map((s) => ({ duration: Math.max(3, Math.min(15, Math.round(Number(s.duration) || 5))), visual: clip(s.visual, 800), motion: clip(s.motion, 300), onScreen: clip(s.onScreen, 80), voiceover: clip(s.voiceover, 300) })),
    }));
  }
  saveProject(p);
  return Response.json({ ok: true });
});

export const DELETE = withUser(async function DELETE(_req: Request, ctx: Ctx) {
  deleteProject((await ctx.params).id);
  return Response.json({ ok: true });
});
