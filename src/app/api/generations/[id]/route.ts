import { deleteGeneration, getGeneration } from '@/lib/db';
import { finishVideo, retryScene, retryStatic } from '@/lib/run';
import { withUser } from '@/lib/hosted';

type Ctx = { params: Promise<{ id: string }> };

export const POST = withUser(async function POST(req: Request, ctx: Ctx) {
  const id = (await ctx.params).id;
  const g = getGeneration(id);
  if (!g) return Response.json({ error: 'Not found' }, { status: 404 });
  const { action, scene } = (await req.json().catch(() => ({}))) as { action?: string; scene?: number };
  try {
    if (action === 'retry' && g.kind === 'static') await retryStatic(id);
    else if (action === 'retry-scene' && g.kind === 'video' && Number.isInteger(scene)) await retryScene(id, scene!);
    else if (action === 'rejoin' && g.kind === 'video') await finishVideo(id);
    else return Response.json({ error: 'Unknown action.' }, { status: 400 });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
});

export const DELETE = withUser(async function DELETE(_req: Request, ctx: Ctx) {
  deleteGeneration((await ctx.params).id);
  return Response.json({ ok: true });
});
