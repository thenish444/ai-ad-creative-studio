'use client';
import { useRef, useState } from 'react';
import type { Brief } from '@/lib/types';
import type { TabProps } from './Studio';
import { api, Card, Notice } from './ui';

const OBJECTIVES = ['Sales', 'App installs', 'Leads', 'Traffic', 'Awareness'];
const ASPECTS = [{ id: '9:16', label: '9:16 Reels / Stories / TikTok' }, { id: '4:5', label: '4:5 Feed' }, { id: '1:1', label: '1:1 Square' }, { id: '16:9', label: '16:9 YouTube' }] as const;

export default function BriefTab({ data, reload, go, setError }: TabProps) {
  const p = data.project;
  const [b, setB] = useState<Brief>(p.brief);
  const [url, setUrl] = useState(p.brief.productUrl || '');
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState(false);
  const prodRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const refRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Brief>) => { setB({ ...b, ...patch }); setSaved(false); };

  async function save(next?: () => void) {
    await api(`/api/projects/${p.id}`, { method: 'PATCH', json: { brief: b } });
    setSaved(true); await reload(); next?.();
  }
  async function upload(kind: string, files: FileList | null) {
    if (!files?.length) return;
    setBusy(kind);
    const fd = new FormData(); fd.append('kind', kind); [...files].forEach((f) => fd.append('file', f));
    try { const r = await api<{ errors: string[] }>(`/api/projects/${p.id}/assets`, { method: 'POST', body: fd }); if (r.errors.length) setError(r.errors.join(' ')); await reload(); }
    catch (e) { setError((e as Error).message); }
    setBusy('');
  }
  async function importUrl() {
    setBusy('import');
    try {
      await api(`/api/projects/${p.id}/import`, { method: 'POST', json: { url } });
      const d = await api<{ project: { brief: Brief } }>(`/api/projects/${p.id}`); setB(d.project.brief); await reload();
    } catch (e) { setError((e as Error).message); }
    setBusy('');
  }
  async function analyze() {
    setBusy('analyze');
    try { const r = await api<{ notes: string }>(`/api/projects/${p.id}/analyze`, { method: 'POST' }); set({ referenceNotes: r.notes }); await reload(); }
    catch (e) { setError((e as Error).message); }
    setBusy('');
  }
  async function removeAsset(id: string) { await api(`/api/projects/${p.id}/assets?asset=${id}`, { method: 'DELETE' }); await reload(); }

  const products = p.assets.filter((a) => a.kind === 'product');
  const logo = p.assets.find((a) => a.kind === 'logo');
  const refs = p.assets.filter((a) => a.kind === 'reference');
  const field = (k: keyof Brief, label: string, placeholder = '', area = false) => (
    <div>
      <label className="label" htmlFor={k}>{label}</label>
      {area
        ? <textarea id={k} rows={4} className="input" placeholder={placeholder} value={(b[k] as string) || ''} onChange={(e) => set({ [k]: e.target.value } as Partial<Brief>)} />
        : <input id={k} className="input" placeholder={placeholder} value={(b[k] as string) || ''} onChange={(e) => set({ [k]: e.target.value } as Partial<Brief>)} />}
    </div>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-5">
        <Card title="Product photos" actions={<button type="button" className="btn btn-secondary !min-h-[38px]" disabled={busy === 'product'} onClick={() => prodRef.current?.click()}>{busy === 'product' ? 'Uploading…' : 'Add photos'}</button>}>
          <input ref={prodRef} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => upload('product', e.target.files)} />
          <div className="mb-3 flex flex-wrap gap-2">
            <input className="input min-w-[220px] flex-1 !min-h-[40px]" placeholder="Or import from a product page URL" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button type="button" className="btn btn-secondary !min-h-[40px]" disabled={!url || busy === 'import'} onClick={importUrl}>{busy === 'import' ? 'Importing…' : 'Import'}</button>
          </div>
          {products.length ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {products.map((a) => (
                <li key={a.id} className="group relative overflow-hidden rounded-lg border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/files/${p.id}/${a.file}`} alt={a.name} className="aspect-square w-full bg-inset object-contain" />
                  <button type="button" aria-label={`Remove ${a.name}`} onClick={() => removeAsset(a.id)} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-bad opacity-0 shadow group-hover:opacity-100 focus:opacity-100">×</button>
                </li>
              ))}
            </ul>
          ) : <Notice>Add 2–6 clear photos of the product (front, side, packaging, in use). The models use them to keep the product accurate.</Notice>}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[14px]">
            <span className="label !mb-0">Logo (optional)</span>
            {logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/files/${p.id}/${logo.file}`} alt="Logo" className="h-10 rounded border border-line bg-inset object-contain p-1" />}
            <button type="button" className="btn btn-secondary !min-h-[34px] !text-[13px]" onClick={() => logoRef.current?.click()}>{logo ? 'Replace' : 'Upload logo'}</button>
            <input ref={logoRef} type="file" accept="image/*" className="sr-only" onChange={(e) => upload('logo', e.target.files)} />
          </div>
        </Card>

        <Card title="Reference videos (optional)" actions={<button type="button" className="btn btn-secondary !min-h-[38px]" disabled={busy === 'reference'} onClick={() => refRef.current?.click()}>{busy === 'reference' ? 'Uploading…' : 'Add video'}</button>}>
          <input ref={refRef} type="file" accept="video/*" multiple className="sr-only" onChange={(e) => upload('reference', e.target.files)} />
          <p className="text-[14px] text-ink-2">Ads you like the style of (up to 3, 200 MB each). AI breaks down their hook, pacing and look, and the storyline follows the same structure without copying.</p>
          {refs.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-[14px]">
              {refs.map((a) => <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg bg-inset px-3 py-2"><span className="truncate">{a.name}</span><button type="button" className="text-bad" onClick={() => removeAsset(a.id)}>Remove</button></li>)}
            </ul>
          )}
          {refs.length > 0 && <button type="button" className="btn btn-secondary mt-3" disabled={busy === 'analyze' || !data.providers.analyzeVideo} onClick={analyze}>{busy === 'analyze' ? 'Watching the videos…' : 'Analyse with Gemini'}</button>}
          {refs.length > 0 && !data.providers.analyzeVideo && <p className="mt-2 text-[13px] text-muted">{data.providers.hosted ? <>Video analysis needs a Gemini key. <a className="underline" href={`${data.providers.keysUrl}#gemini`}>Add it in Your keys</a>, or describe the reference below instead.</> : 'Video analysis needs GEMINI_API_KEY. You can describe the reference below instead.'}</p>}
          <div className="mt-3">{field('referenceNotes', 'Reference notes', 'Hook, pacing, camera style, music…', true)}</div>
        </Card>
      </div>

      <Card title="Brief">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">{field('product', 'Product')}{field('brand', 'Brand')}</div>
          {field('details', 'What it is and why people buy it', 'Key benefits, ingredients/materials, price, proof points. Only facts the ad may use.', true)}
          {field('audience', 'Audience', 'e.g. Working women 25–40 in metro India who buy skincare online')}
          <div>
            <span className="label">Objective</span>
            <div className="flex flex-wrap gap-1.5">{OBJECTIVES.map((o) => <button key={o} type="button" className="chip !min-h-[36px]" aria-pressed={b.objective === o} onClick={() => set({ objective: o })}>{o}</button>)}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">{field('offer', 'Offer (optional)', 'e.g. 20% off this week')}{field('cta', 'Call to action', 'Shop now')}</div>
          <div className="grid gap-3 sm:grid-cols-2">{field('tone', 'Tone and style', 'Warm, confident, UGC feel')}{field('language', 'Language', 'English, Hindi, Hinglish…')}</div>
          <div>
            <span className="label">Format</span>
            <div className="flex flex-wrap gap-1.5">{ASPECTS.map((a) => <button key={a.id} type="button" className="chip !min-h-[36px]" aria-pressed={b.aspect === a.id} onClick={() => set({ aspect: a.id })}>{a.label}</button>)}</div>
          </div>
          {field('rules', 'Brand rules (optional)', 'Words or claims to avoid, colours, must-show elements')}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button type="button" className="btn btn-primary" onClick={() => save(() => go('story'))}>Save and write the story</button>
            <button type="button" className="btn btn-secondary" onClick={() => save()}>Save</button>
            {saved && <span className="text-[14px] text-good">Saved</span>}
          </div>
        </div>
      </Card>
    </div>
  );
}
