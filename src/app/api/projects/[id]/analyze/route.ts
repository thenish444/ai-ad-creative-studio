import fs from 'fs';
import path from 'path';
import { getProject, projectDir, saveProject } from '@/lib/db';
import { analyzeReference } from '@/lib/llm';
import { withUser } from '@/lib/hosted';

export const POST = withUser(async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const p = getProject((await ctx.params).id);
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const refs = p.assets.filter((a) => a.kind === 'reference');
  if (!refs.length) return Response.json({ error: 'Upload a reference video first.' }, { status: 400 });
  try {
    const notes: string[] = [];
    for (const r of refs) notes.push(`${r.name}:\n${await analyzeReference(fs.readFileSync(path.join(projectDir(p.id), r.file)), r.mime || 'video/mp4', r.name)}`);
    p.brief.referenceNotes = notes.join('\n\n').slice(0, 4000);
    saveProject(p);
    return Response.json({ ok: true, notes: p.brief.referenceNotes });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
});
