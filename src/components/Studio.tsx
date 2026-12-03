'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Generation, Project } from '@/lib/types';
import type { providerStatus } from '@/lib/providers/catalog';
import { BRAND } from '@/lib/brand';
import { api, Card } from './ui';
import BriefTab from './BriefTab';
import StoryTab from './StoryTab';
import CreateTab from './CreateTab';
import LibraryTab from './LibraryTab';

export type Providers = ReturnType<typeof providerStatus>;
export type ProjectData = { project: Project; generations: Generation[]; providers: Providers };
export type TabProps = { data: ProjectData; reload: () => Promise<void>; go: (t: Tab) => void; setError: (e: string) => void };
type ListItem = { id: string; name: string; updated_at: string; outputs: number; cover: string | null };
const TABS = [{ id: 'brief', label: '1. Brief' }, { id: 'story', label: '2. Story' }, { id: 'create', label: '3. Create' }, { id: 'library', label: '4. Library' }] as const;
export type Tab = (typeof TABS)[number]['id'];

export default function Studio({ passwordSet }: { passwordSet: boolean }) {
  const [list, setList] = useState<ListItem[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [data, setData] = useState<ProjectData | null>(null);
  const [tab, setTab] = useState<Tab>('brief');
  const [error, setError] = useState('');
  const [name, setName] = useState('');

  const loadList = useCallback(async () => { setList(await api<ListItem[]>('/api/projects')); }, []);
  const reload = useCallback(async () => {
    if (!current) return;
    try { setData(await api<ProjectData>(`/api/projects/${current}`)); } catch (e) { setError((e as Error).message); }
  }, [current]);

  useEffect(() => { api<ListItem[]>('/api/projects').then(setList).catch((e) => setError(e.message)); }, []);
  useEffect(() => {
    if (!current) return;
    let live = true;
    api<ProjectData>(`/api/projects/${current}`).then((d) => { if (live) { setData(d); setTab(d.project.concepts.length ? (d.generations.length ? 'library' : 'create') : 'brief'); } }).catch((e) => setError(e.message));
    return () => { live = false; };
  }, [current]);

  const busy = data?.generations.some((g) => g.status === 'running' || g.status === 'queued');
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [busy, reload]);

  async function create() {
    setError('');
    try { const p = await api<{ id: string }>('/api/projects', { method: 'POST', json: { name } }); setName(''); await loadList(); setCurrent(p.id); }
    catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <button type="button" className="flex items-center gap-2.5 font-semibold" onClick={() => { setCurrent(null); setData(null); loadList(); }}>
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg bg-ink font-mono text-sm text-white">S</span>
            {BRAND.appName}
          </button>
          {data && (
            <nav aria-label="Steps" className="flex flex-wrap items-center gap-1.5">
              <span className="mr-2 max-w-[220px] truncate text-[14px] text-muted">{data.project.name}</span>
              {TABS.map((t) => <button key={t.id} type="button" className="chip !min-h-[38px]" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
            </nav>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6">
        {!passwordSet && <p role="alert" className="mb-4 rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">No <code>DASHBOARD_PASSWORD</code> is set. Anyone with this URL can spend your API credit. Set one before sharing the link.</p>}
        {error && <p role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad"><span>{error}</span><button type="button" onClick={() => setError('')} aria-label="Dismiss">×</button></p>}

        {!current || !data ? (
          <div className="space-y-5">
            <div>
              <h1 className="text-3xl font-bold tracking-tight md:text-[40px]">Make ads from your product photos</h1>
              <p className="mt-2 max-w-[64ch] text-[17px] text-ink-2">Add product photos and a brief, let AI write the storyline (or write your own), then generate static ads or full video ads with Seedance, Gemini, Kling and more, using your own API keys.</p>
            </div>
            <Card title="New project">
              <div className="flex flex-wrap gap-2">
                <input className="input min-w-[240px] flex-1" placeholder="Product name, e.g. Wool Runner sneakers" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && create()} />
                <button type="button" className="btn btn-primary" disabled={!name.trim()} onClick={create}>Create</button>
              </div>
            </Card>
            {list && list.length > 0 && (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {list.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => setCurrent(p.id)} className="card w-full overflow-hidden text-left transition-shadow hover:shadow-md">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.cover ? <img src={`/api/files/${p.id}/${p.cover}`} alt="" className="aspect-[4/3] w-full bg-inset object-cover" /> : <div className="aspect-[4/3] w-full bg-inset" />}
                      <div className="p-3"><p className="truncate font-medium">{p.name}</p><p className="text-[13px] text-muted">{p.outputs} creative{p.outputs === 1 ? '' : 's'} · {new Date(p.updated_at).toLocaleDateString()}</p></div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            {tab === 'brief' && <BriefTab data={data} reload={reload} go={setTab} setError={setError} />}
            {tab === 'story' && <StoryTab data={data} reload={reload} go={setTab} setError={setError} />}
            {tab === 'create' && <CreateTab data={data} reload={reload} go={setTab} setError={setError} />}
            {tab === 'library' && <LibraryTab data={data} reload={reload} go={setTab} setError={setError} />}
          </>
        )}
      </main>

      {BRAND.showCredit && (
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-6 py-5 text-sm text-muted">
            <span>Built by <a className="font-medium text-ink underline-offset-2 hover:underline" href={BRAND.creditUrl} target="_blank" rel="noreferrer">{BRAND.creditName}</a>, performance marketing for founders.</span>
            <a className="underline-offset-2 hover:underline" href={BRAND.repoUrl} target="_blank" rel="noreferrer">Open source on GitHub</a>
          </div>
        </footer>
      )}
    </div>
  );
}
