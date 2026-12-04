'use client';
import { useState } from 'react';
import type { GenerateRequest, ImageProvider, VideoProvider } from '@/lib/types';
import type { TabProps } from './Studio';
import { api, Card, Notice, Pill, Toggle } from './ui';

export default function CreateTab({ data, reload, go, setError }: TabProps) {
  const p = data.project;
  const pv = data.providers;
  const firstReady = <T extends string>(o: Record<T, { ready: boolean }>, pref: T[]) => pref.find((k) => o[k]?.ready) || pref[0];
  const [req, setReq] = useState<GenerateRequest>({
    conceptId: p.concepts[0]?.id || '', type: 'video',
    imageProvider: firstReady<ImageProvider>(pv.image, ['gemini', 'openai', 'seedream']),
    videoProvider: firstReady<VideoProvider>(pv.video, ['seedance', 'gemini-omni', 'fal']),
    variations: 3, renderText: true, resolution: '720p', audio: true, directReference: false,
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<GenerateRequest>) => setReq({ ...req, ...patch });

  if (!p.concepts.length) return <Card title="Create"><p className="text-muted">Write or generate a storyline first. <button type="button" className="text-signal hover:underline" onClick={() => go('story')}>Go to Story</button></p></Card>;
  const concept = p.concepts.find((c) => c.id === req.conceptId) || p.concepts[0];
  const ip = pv.image[req.imageProvider];
  const vp = pv.video[req.videoProvider || 'seedance'];
  const seconds = concept.scenes.reduce((s, x) => s + x.duration, 0);
  const noProduct = !p.assets.some((a) => a.kind === 'product');
  const ready = !noProduct && (req.type === 'static' ? ip.ready : vp.ready && (req.directReference || ip.ready));

  async function start() {
    setBusy(true);
    try { await api(`/api/projects/${p.id}/generate`, { method: 'POST', json: { ...req, conceptId: concept.id } }); await reload(); go('library'); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const providerSelect = (kind: 'image' | 'video') => {
    const list = pv[kind] as unknown as Record<string, { name: string; ready: boolean; models: { id: string; label: string }[]; keyUrl: string; addKeyUrl?: string; note?: string }>;
    const cur = kind === 'image' ? req.imageProvider : req.videoProvider!;
    const model = kind === 'image' ? req.imageModel : req.videoModel;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(list).map(([id, x]) => (
            <button key={id} type="button" className="chip !min-h-[38px]" aria-pressed={cur === id}
              onClick={() => (kind === 'image' ? set({ imageProvider: id as ImageProvider, imageModel: undefined }) : set({ videoProvider: id as VideoProvider, videoModel: undefined }))}>
              <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${x.ready ? 'bg-good' : 'bg-line-strong'}`} />{x.name}
            </button>
          ))}
        </div>
        <select aria-label={`${kind} model`} className="input" value={model || list[cur].models[0].id} onChange={(e) => (kind === 'image' ? set({ imageModel: e.target.value }) : set({ videoModel: e.target.value }))}>
          {list[cur].models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        {list[cur].note && <p className="text-[13px] text-muted">{list[cur].note}</p>}
        {!list[cur].ready && (list[cur].addKeyUrl
          ? <p className="text-[13px] text-bad">You haven&apos;t added a {list[cur].name} key yet. <a className="font-semibold underline" href={list[cur].addKeyUrl}>Add it in Your keys</a>, then reload this page.</p>
          : <p className="text-[13px] text-bad">No key set for {list[cur].name}. <a className="underline" href={list[cur].keyUrl} target="_blank" rel="noreferrer">Get a key</a> and add it to .env.</p>)}
      </div>
    );
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <Card title="What to make">
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="concept">Concept</label>
            <select id="concept" className="input" value={concept.id} onChange={(e) => set({ conceptId: e.target.value })}>
              {p.concepts.map((c) => <option key={c.id} value={c.id}>{c.angle} ({c.scenes.length} scenes, {c.scenes.reduce((s, x) => s + x.duration, 0)}s)</option>)}
            </select>
            <p className="mt-1.5 text-[14px] text-ink-2">{concept.hook || concept.storyline}</p>
          </div>
          <div>
            <span className="label">Format</span>
            <div className="flex gap-1.5">
              <button type="button" className="chip !min-h-[40px]" aria-pressed={req.type === 'video'} onClick={() => set({ type: 'video' })}>Video ad</button>
              <button type="button" className="chip !min-h-[40px]" aria-pressed={req.type === 'static'} onClick={() => set({ type: 'static' })}>Static ads</button>
            </div>
            <p className="mt-1.5 text-[13px] text-muted">{p.brief.aspect} · change it in the Brief.</p>
          </div>
          {req.type === 'static' ? (
            <>
              <label className="block text-[14px]"><span className="label">Variations</span>
                <select className="input" value={req.variations} onChange={(e) => set({ variations: Number(e.target.value) })}>{[1, 2, 3, 4, 6].map((n) => <option key={n}>{n}</option>)}</select>
              </label>
              <Toggle checked={req.renderText !== false} onChange={(v) => set({ renderText: v })} label="Put the headline, offer and CTA on the image" hint="Nano Banana Pro and GPT Image spell text best. Turn off to add text yourself." />
            </>
          ) : (
            <>
              <label className="block text-[14px]"><span className="label">Resolution</span>
                <select className="input" value={req.resolution} onChange={(e) => set({ resolution: e.target.value as GenerateRequest['resolution'] })}>
                  <option value="480p">480p (drafts, cheapest)</option><option value="720p">720p</option><option value="1080p">1080p</option>
                </select>
              </label>
              <Toggle checked={req.audio !== false} onChange={(v) => set({ audio: v })} label="Native audio: voiceover and sound from the video model" hint="Turn off for silent clips you'll score in your editor." />
              <Toggle checked={Boolean(req.directReference)} onChange={(v) => set({ directReference: v })} label="Skip first frames: send product photos straight to the video model" hint="Faster and cheaper, but the product is usually more accurate with first frames." />
            </>
          )}
        </div>
      </Card>

      <div className="space-y-5">
        {(req.type === 'static' || !req.directReference) && (
          <Card title={req.type === 'static' ? 'Image model' : 'Image model (first frame of each scene)'}>{providerSelect('image')}</Card>
        )}
        {req.type === 'video' && <Card title="Video model">{providerSelect('video')}</Card>}
        <Card>
          {noProduct && <div className="mb-3"><Notice tone="warn">Upload product photos in the Brief first.</Notice></div>}
          <p className="text-[14px] text-ink-2">
            {req.type === 'static'
              ? <>Makes <strong>{req.variations}</strong> images with <strong>{ip.name}</strong>.</>
              : <>Makes <strong>{concept.scenes.length}</strong> scenes ({seconds}s){req.directReference ? '' : <> with a first frame from <strong>{ip.name}</strong></>}, animates each with <strong>{vp.name}</strong>, then joins them into one MP4. Video models take a few minutes per scene and usage is billed by your provider.</>}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={start}>{busy ? 'Starting…' : req.type === 'static' ? 'Generate images' : 'Generate video'}</button>
            <Pill>Your keys, your account</Pill>
          </div>
        </Card>
      </div>
    </div>
  );
}
