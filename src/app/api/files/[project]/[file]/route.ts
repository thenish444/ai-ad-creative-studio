import fs from 'fs';
import path from 'path';
import { filesDir } from '@/lib/db';
import { withUser } from '@/lib/hosted';

const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };

/** Serves project files (behind the dashboard password). Supports byte ranges so videos can be scrubbed. */
export const GET = withUser(async function GET(req: Request, ctx: { params: Promise<{ project: string; file: string }> }) {
  const { project, file } = await ctx.params;
  if (!/^[a-f0-9]{6,20}$/.test(project) || !/^[\w.-]+$/.test(file)) return new Response('Not found', { status: 404 });
  const root = filesDir();
  const p = path.join(root, project, file);
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p)) return new Response('Not found', { status: 404 });
  const size = fs.statSync(p).size;
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const dl: Record<string, string> = new URL(req.url).searchParams.get('download') ? { 'Content-Disposition': `attachment; filename="${file}"` } : {};
  const range = req.headers.get('range')?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    const buf = Buffer.alloc(end - start + 1);
    const fd = fs.openSync(p, 'r'); fs.readSync(fd, buf, 0, buf.length, start); fs.closeSync(fd);
    return new Response(new Uint8Array(buf), { status: 206, headers: { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': String(buf.length), 'Cache-Control': 'private, max-age=3600', ...dl } });
  }
  return new Response(new Uint8Array(fs.readFileSync(p)), { headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(size), 'Cache-Control': 'private, max-age=3600', ...dl } });
});
