import { startGeneration } from '@/lib/run';
import type { GenerateRequest } from '@/lib/types';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const body = (await req.json().catch(() => ({}))) as GenerateRequest;
  try {
    const gens = startGeneration((await ctx.params).id, body);
    return Response.json({ ok: true, ids: gens.map((g) => g.id) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
