import { getProject, saveProject } from '@/lib/db';
import { writeConcepts } from '@/lib/llm';
import { withUser } from '@/lib/hosted';

export const POST = withUser(async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { count?: number; seconds?: number; replace?: boolean; sceneMin?: number; sceneMax?: number };
  if (!p.brief.product) return Response.json({ error: 'Add the product name in the brief first.' }, { status: 400 });
  const count = Math.max(1, Math.min(5, b.count || 3));
  const seconds = Math.max(5, Math.min(60, b.seconds || 15));
  const range: [number, number] = [Math.max(3, Math.min(15, b.sceneMin || 4)), Math.max(4, Math.min(15, b.sceneMax || 8))];
  try {
    const concepts = await writeConcepts(p.brief, count, seconds, range);
    p.concepts = b.replace ? concepts : [...concepts, ...p.concepts].slice(0, 12);
    saveProject(p);
    return Response.json({ ok: true, added: concepts.length });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
});
