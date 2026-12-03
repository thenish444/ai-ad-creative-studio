'use client';
import { useState } from 'react';
import type { Generation } from '@/lib/types';
import type { TabProps } from './Studio';
import { api, Card, Pill } from './ui';

export default function LibraryTab({ data, reload, go, setError }: TabProps) {
  const p = data.project;
  const [openVideo, setOpenVideo] = useState<string | null>(null);
  const top = data.generations.filter((g) => g.kind === 'static' || g.kind === 'video');
  const children = (id: string) => data.generations.filter((g) => g.parent === id);
  const concept = (id: string) => p.concepts.find((c) => c.id === id);
  const file = (f: string, dl = false) => `/api/files/${p.id}/${f}${dl ? '?download=1' : ''}`;

  async function act(id: string, body: Record<string, unknown>) {
    try { await api(`/api/generations/${id}`, { method: 'POST', json: body }); await reload(); } catch (e) { setError((e as Error).message); }
  }
  async function remove(id: string) {
    if (!confirm('Delete this creative?')) return;
    await api(`/api/generations/${id}`, { method: 'DELETE' }); await reload();
  }

  if (!top.length) return <Card title="Library"><p className="text-muted">Nothing generated yet. <button type="button" className="text-signal hover:underline" onClick={() => go('create')}>Create ads</button></p></Card>;
  const aspect = p.brief.aspect.replace(':', '/');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Library</h2>
        <button type="button" className="btn btn-primary" onClick={() => go('create')}>Create more</button>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {top.map((g) => {
          const c = concept(g.concept_id);
          const kids = children(g.id);
          const clips = kids.filter((k) => k.kind === 'clip');
          const scenesDone = new Set(clips.filter((k) => k.status === 'done').map((k) => k.scene)).size;
          return (
            <li key={g.id} className="card overflow-hidden">
              <div className="relative bg-inset" style={{ aspectRatio: aspect }}>
                {g.status === 'done' && g.file && g.kind === 'static' && /* eslint-disable-next-line @next/next/no-img-element */ <img src={file(g.file)} alt={c?.angle || 'Ad'} className="h-full w-full object-cover" />}
                {g.status === 'done' && g.file && g.kind === 'video' && <video src={file(g.file)} poster={file(`${g.id}.jpg`)} controls playsInline preload="metadata" className="h-full w-full bg-black object-contain" />}
                {g.status !== 'done' && (
                  <div className="absolute inset-0 grid place-items-center p-4 text-center text-[14px]">
                    {g.status === 'error'
                      ? <p className="text-bad">{g.error}</p>
                      : <div><span className="mx-auto mb-3 block h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-signal" aria-hidden="true" /><p className="text-ink-2">{g.kind === 'video' ? `${scenesDone}/${(g.meta.scenes as number) || '?'} scenes done` : 'Generating'}</p><p className="mt-1 text-[12px] text-muted">{g.progress}</p></div>}
                  </div>
                )}
              </div>
              <div className="space-y-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-medium" title={c?.angle}>{c?.angle || 'Concept removed'}</p>
                  <Pill tone={g.status === 'done' ? 'good' : g.status === 'error' ? 'bad' : 'signal'}>{g.kind}</Pill>
                </div>
                <p className="text-[12px] text-muted">{g.provider} · {g.model} · {new Date(g.created_at).toLocaleString()}</p>
                <div className="flex flex-wrap gap-1.5">
                  {g.status === 'done' && g.file && <a className="btn btn-secondary !min-h-[32px] !px-3 !text-[13px]" href={file(g.file, true)}>Download</a>}
                  {g.kind === 'static' && g.status === 'error' && <button type="button" className="btn btn-secondary !min-h-[32px] !px-3 !text-[13px]" onClick={() => act(g.id, { action: 'retry' })}>Retry</button>}
                  {g.kind === 'video' && clips.length > 0 && <button type="button" className="btn btn-secondary !min-h-[32px] !px-3 !text-[13px]" onClick={() => setOpenVideo(openVideo === g.id ? null : g.id)}>{openVideo === g.id ? 'Hide scenes' : 'Scenes'}</button>}
                  <button type="button" className="btn btn-secondary !min-h-[32px] !px-3 !text-[13px]" onClick={() => remove(g.id)}>Delete</button>
                </div>
                {openVideo === g.id && <Scenes g={g} kids={kids} file={file} onRetry={(scene) => act(g.id, { action: 'retry-scene', scene })} onRejoin={() => act(g.id, { action: 'rejoin' })} />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Scenes({ g, kids, file, onRetry, onRejoin }: { g: Generation; kids: Generation[]; file: (f: string, dl?: boolean) => string; onRetry: (s: number) => void; onRejoin: () => void }) {
  const n = (g.meta.scenes as number) || Math.max(0, ...kids.map((k) => (k.scene ?? 0) + 1));
  const busy = g.status === 'running' || g.status === 'queued';
  return (
    <div className="space-y-2 border-t border-line pt-2">
      {Array.from({ length: n }, (_, i) => {
        const latest = (kind: string) => kids.filter((k) => k.kind === kind && k.scene === i).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
        const kf = latest('keyframe'), clip = latest('clip');
        const err = clip?.error || kf?.error;
        return (
          <div key={i} className="flex items-start gap-2 text-[13px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {kf?.file ? <img src={file(kf.file)} alt="" className="h-12 w-12 shrink-0 rounded object-cover" /> : <span className="h-12 w-12 shrink-0 rounded bg-inset" />}
            <div className="min-w-0 flex-1">
              <p className="font-medium">Scene {i + 1} <span className="font-normal text-muted">· {clip?.status === 'done' ? 'done' : clip?.status || kf?.status || 'waiting'}</span></p>
              {err && <p className="text-bad">{err}</p>}
              {!err && clip?.progress && <p className="text-muted">{clip.progress}</p>}
              <div className="mt-1 flex gap-2">
                {clip?.file && <a className="text-signal hover:underline" href={file(clip.file)} target="_blank" rel="noreferrer">Clip</a>}
                <button type="button" className="text-signal hover:underline disabled:opacity-50" disabled={busy} onClick={() => onRetry(i)}>Regenerate</button>
              </div>
            </div>
          </div>
        );
      })}
      {g.status === 'error' && kids.every((k) => k.kind !== 'clip' || k.status === 'done') && <button type="button" className="btn btn-secondary !min-h-[32px] !px-3 !text-[13px]" onClick={onRejoin}>Join scenes again</button>}
    </div>
  );
}
