'use client';
import { useState } from 'react';
import type { Concept, Scene } from '@/lib/types';
import type { TabProps } from './Studio';
import { api, Card, Notice, Pill } from './ui';

const blankScene = (): Scene => ({ duration: 5, visual: '', motion: '', onScreen: '', voiceover: '' });
const blankConcept = (): Concept => ({ id: Math.random().toString(36).slice(2, 10), angle: 'My concept', hook: '', storyline: '', headline: '', scenes: [blankScene()], source: 'user' });

export default function StoryTab({ data, reload, go, setError }: TabProps) {
  const p = data.project;
  const [concepts, setConcepts] = useState<Concept[]>(p.concepts);
  const [open, setOpen] = useState<string | null>(p.concepts[0]?.id || null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [opts, setOpts] = useState({ count: 3, seconds: 15 });

  const update = (id: string, patch: Partial<Concept>) => { setConcepts((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch, source: c.source === 'ai' && Object.keys(patch).length ? c.source : c.source } : c))); setDirty(true); };
  const updateScene = (c: Concept, i: number, patch: Partial<Scene>) => update(c.id, { scenes: c.scenes.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  async function save() { await api(`/api/projects/${p.id}`, { method: 'PATCH', json: { concepts } }); setDirty(false); await reload(); }
  async function write() {
    setBusy(true);
    try {
      if (dirty) await save();
      await api(`/api/projects/${p.id}/concepts`, { method: 'POST', json: { count: opts.count, seconds: opts.seconds } });
      const d = await api<{ project: { concepts: Concept[] } }>(`/api/projects/${p.id}`);
      setConcepts(d.project.concepts); setOpen(d.project.concepts[0]?.id || null); setDirty(false); await reload();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <Card title="Storyline" actions={<>
        <button type="button" className="btn btn-secondary" onClick={() => { const c = blankConcept(); setConcepts([c, ...concepts]); setOpen(c.id); setDirty(true); }}>Write my own</button>
        <button type="button" className="btn btn-primary" disabled={busy || !data.providers.story} onClick={write}>{busy ? 'Writing…' : 'Write with AI'}</button>
      </>}>
        <div className="flex flex-wrap items-end gap-3 text-[14px]">
          <label><span className="label">Concepts</span><select className="input !w-auto" value={opts.count} onChange={(e) => setOpts({ ...opts, count: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
          <label><span className="label">Video length</span><select className="input !w-auto" value={opts.seconds} onChange={(e) => setOpts({ ...opts, seconds: Number(e.target.value) })}>{[8, 15, 20, 30, 45].map((n) => <option key={n} value={n}>{n} seconds</option>)}</select></label>
          <span className="pb-3 text-muted">Each concept is a different angle with a scene-by-scene script: visuals, camera motion, on-screen text and voiceover.</span>
        </div>
        {!data.providers.story && <div className="mt-3"><Notice>{data.providers.hosted ? <>To write storylines with AI, <a className="font-semibold underline" href={`${data.providers.keysUrl}#gemini`}>add a Gemini, OpenAI or Claude key in Your keys</a>. Or click &ldquo;Write my own&rdquo;.</> : 'Add GEMINI_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY to write storylines with AI, or write your own.'}</Notice></div>}
      </Card>

      {concepts.length === 0 && <p className="text-muted">No concepts yet.</p>}
      {concepts.map((c) => {
        const total = c.scenes.reduce((s, x) => s + x.duration, 0);
        const isOpen = open === c.id;
        return (
          <Card key={c.id}>
            <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
              <span className="flex items-center gap-2"><span className="text-lg font-semibold">{c.angle || 'Untitled concept'}</span><Pill tone={c.source === 'ai' ? 'signal' : 'neutral'}>{c.source === 'ai' ? 'AI' : 'Yours'}</Pill></span>
              <span className="text-[14px] text-muted">{c.scenes.length} scenes · {total}s {isOpen ? '▲' : '▼'}</span>
            </button>
            {!isOpen && c.hook && <p className="mt-1 text-[14px] text-ink-2">{c.hook}</p>}
            {isOpen && (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div><label className="label">Angle</label><input className="input" value={c.angle} onChange={(e) => update(c.id, { angle: e.target.value })} /></div>
                  <div><label className="label">Headline (static ads)</label><input className="input" value={c.headline} onChange={(e) => update(c.id, { headline: e.target.value })} /></div>
                </div>
                <div><label className="label">Hook (first 2 seconds)</label><input className="input" value={c.hook} onChange={(e) => update(c.id, { hook: e.target.value })} /></div>
                <div><label className="label">Storyline</label><textarea rows={3} className="input" value={c.storyline} onChange={(e) => update(c.id, { storyline: e.target.value })} /></div>
                <ol className="space-y-3">
                  {c.scenes.map((s, i) => (
                    <li key={i} className="rounded-xl border border-line p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-[14px]">Scene {i + 1}</strong>
                        <div className="flex items-center gap-2 text-[13px]">
                          <label className="flex items-center gap-1">Seconds<input type="number" min={3} max={15} className="input !min-h-[32px] !w-16 !py-1" value={s.duration} onChange={(e) => updateScene(c, i, { duration: Number(e.target.value) || 5 })} /></label>
                          <button type="button" className="text-muted hover:text-ink" disabled={i === 0} onClick={() => { const sc = [...c.scenes]; [sc[i - 1], sc[i]] = [sc[i], sc[i - 1]]; update(c.id, { scenes: sc }); }} aria-label="Move up">↑</button>
                          <button type="button" className="text-bad" disabled={c.scenes.length === 1} onClick={() => update(c.id, { scenes: c.scenes.filter((_, j) => j !== i) })}>Remove</button>
                        </div>
                      </div>
                      <div className="grid gap-2 md:grid-cols-2">
                        <div className="md:col-span-2"><label className="label !text-[13px]">What we see</label><textarea rows={2} className="input" value={s.visual} onChange={(e) => updateScene(c, i, { visual: e.target.value })} placeholder="Subject, setting, lighting, framing" /></div>
                        <div><label className="label !text-[13px]">Camera / motion</label><input className="input" value={s.motion} onChange={(e) => updateScene(c, i, { motion: e.target.value })} placeholder="Slow push-in" /></div>
                        <div><label className="label !text-[13px]">On-screen text</label><input className="input" value={s.onScreen} onChange={(e) => updateScene(c, i, { onScreen: e.target.value })} /></div>
                        <div className="md:col-span-2"><label className="label !text-[13px]">Voiceover / dialogue</label><input className="input" value={s.voiceover} onChange={(e) => updateScene(c, i, { voiceover: e.target.value })} /></div>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary" disabled={c.scenes.length >= 8} onClick={() => update(c.id, { scenes: [...c.scenes, blankScene()] })}>Add scene</button>
                  <button type="button" className="btn btn-secondary" onClick={() => { setConcepts(concepts.filter((x) => x.id !== c.id)); setDirty(true); }}>Delete concept</button>
                </div>
              </div>
            )}
          </Card>
        );
      })}

      {concepts.length > 0 && (
        <div className="sticky bottom-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white/95 p-3 shadow-sm">
          <button type="button" className="btn btn-primary" onClick={async () => { await save(); go('create'); }}>Save and create ads</button>
          <button type="button" className="btn btn-secondary" disabled={!dirty} onClick={save}>{dirty ? 'Save changes' : 'Saved'}</button>
          <span className="text-[13px] text-muted">On-screen text is best added in your editor; video models often misspell words on screen.</span>
        </div>
      )}
    </div>
  );
}
