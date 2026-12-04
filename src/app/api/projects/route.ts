import { createProject, listGenerations, listProjects } from '@/lib/db';
import { withUser } from '@/lib/hosted';
export const dynamic = 'force-dynamic';
export const GET = withUser(async function GET(_req: Request) {
  return Response.json(listProjects().map((p) => {
    const gens = listGenerations(p.id).filter((g) => (g.kind === 'static' || g.kind === 'video') && g.status === 'done');
    return { id: p.id, name: p.name, updated_at: p.updated_at, outputs: gens.length, cover: gens.find((g) => g.file)?.kind === 'video' ? `${gens.find((g) => g.file)!.id}.jpg` : gens.find((g) => g.file)?.file || null };
  }));
});
export const POST = withUser(async function POST(req: Request) {
  const { name } = (await req.json().catch(() => ({}))) as { name?: string };
  const n = (name || '').trim().slice(0, 80);
  if (!n) return Response.json({ error: 'Name the project (usually the product).' }, { status: 400 });
  return Response.json(createProject(n));
});
