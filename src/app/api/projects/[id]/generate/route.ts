import { startGeneration } from '@/lib/run';
import type { GenerateRequest } from '@/lib/types';
import { checkQuota, HostedError, withUser } from '@/lib/hosted';

export const POST = withUser(async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const body = (await req.json().catch(() => ({}))) as GenerateRequest;
  try {
    await checkQuota();
    const gens = startGeneration((await ctx.params).id, body);
    return Response.json({ ok: true, ids: gens.map((g) => g.id) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof HostedError ? e.status : 400 });
  }
});
