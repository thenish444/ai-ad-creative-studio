import type { Aspect, VideoProvider } from '../types';
import { arkBase, falBase, FAL_PRESETS, geminiBase, keys } from './catalog';
import { ApiError, callJson, dataUrl, download, poll } from '../http';
import type { RefImage } from './image';

export type VideoJob = {
  prompt: string;
  /** First frame (keyframe) for image-to-video. */
  firstFrame?: RefImage;
  /** Reference images (product photos) when no first frame is used. */
  references?: RefImage[];
  aspect: Aspect;
  seconds: number;
  resolution: '480p' | '720p' | '1080p';
  audio: boolean;
  onProgress?: (msg: string) => void;
};

/* ---------------------------------------------------------------- Seedance (BytePlus ModelArk) */

export const SEEDANCE_RATIO: Record<Aspect, string> = { '9:16': '9:16', '1:1': '1:1', '4:5': '3:4', '16:9': '16:9' };

export function seedanceBody(model: string, job: VideoJob) {
  const content: Record<string, unknown>[] = [{ type: 'text', text: job.prompt }];
  if (job.firstFrame) content.push({ type: 'image_url', image_url: { url: dataUrl(job.firstFrame.data, job.firstFrame.mime) }, role: 'first_frame' });
  else for (const r of (job.references || []).slice(0, 9)) content.push({ type: 'image_url', image_url: { url: dataUrl(r.data, r.mime) }, role: 'reference_image' });
  const fastOrMini = /fast|mini/.test(model);
  const resolution = fastOrMini && job.resolution === '1080p' ? '720p' : job.resolution;
  return {
    model, content, ratio: SEEDANCE_RATIO[job.aspect],
    duration: Math.max(4, Math.min(15, Math.round(job.seconds))),
    resolution, generate_audio: job.audio, watermark: false,
  };
}

/** Find the video URL in a task response without depending on its exact nesting. */
export function findVideoUrl(o: unknown): string | null {
  if (!o || typeof o !== 'object') return null;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (k === 'video_url' && typeof v === 'string' && /^https?:/.test(v)) return v;
    if (k === 'url' && typeof v === 'string' && /\.(mp4|mov|webm)(\?|$)/i.test(v)) return v;
    const deeper = findVideoUrl(v);
    if (deeper) return deeper;
  }
  return null;
}

async function seedance(model: string, job: VideoJob): Promise<Buffer> {
  const base = `${arkBase()}/api/v3/contents/generations/tasks`;
  const headers = { Authorization: `Bearer ${keys.ark()}`, 'Content-Type': 'application/json' };
  const created = await callJson<{ id?: string }>(base, { method: 'POST', label: 'Seedance', headers, body: JSON.stringify(seedanceBody(model, job)) });
  if (!created.id) throw new ApiError('Seedance: no task ID returned.');
  const url = await poll(async () => {
    const t = await callJson<{ status?: string; error?: { message?: string } }>(`${base}/${created.id}`, { label: 'Seedance', headers });
    if (t.status === 'succeeded') return findVideoUrl(t) || '';
    if (t.status === 'failed' || t.status === 'expired' || t.status === 'cancelled') throw new ApiError(`Seedance: task ${t.status}. ${t.error?.message || ''}`);
    job.onProgress?.(`Seedance: ${t.status || 'working'}`);
    return null;
  }, { label: 'Seedance', maxMinutes: 30 });
  if (!url) throw new ApiError('Seedance finished but returned no video URL.');
  return download(url, 'Seedance');
}

/* ---------------------------------------------------------------- Gemini Omni (Interactions API) */

export function omniBody(model: string, job: VideoJob) {
  const imgs = job.firstFrame ? [job.firstFrame] : (job.references || []).slice(0, 3);
  const refNote = job.firstFrame ? 'Use <IMAGE_REF_0> as the first frame.' : imgs.length ? `The product must look exactly like ${imgs.map((_, i) => `<IMAGE_REF_${i}>`).join(', ')}.` : '';
  return {
    model,
    input: [
      ...imgs.map((r) => ({ type: 'image', data: r.data.toString('base64'), mime_type: r.mime })),
      { type: 'text', text: `${refNote} ${job.prompt}${job.audio ? '' : ' No dialogue or voiceover; ambient sound and music only.'}`.trim() },
    ],
    response_format: { type: 'video', aspect_ratio: job.aspect === '16:9' ? '16:9' : '9:16', resolution: job.resolution === '480p' ? '720p' : job.resolution },
    ...(job.firstFrame ? { generation_config: { video_config: { task: 'image_to_video' } } } : imgs.length ? { generation_config: { video_config: { task: 'reference_to_video' } } } : {}),
  };
}

export function omniVideo(j: unknown): { data?: string; uri?: string } | null {
  const steps = (j as { steps?: { type: string; content?: { type: string; data?: string; uri?: string }[] }[] }).steps || [];
  for (const s of steps) for (const c of s.content || []) if (c.type === 'video' && (c.data || c.uri)) return { data: c.data, uri: c.uri };
  return null;
}

async function omni(model: string, job: VideoJob): Promise<Buffer> {
  job.onProgress?.('Gemini Omni: generating (this call waits for the finished video)');
  const j = await callJson(`${geminiBase()}/v1beta/interactions`, {
    method: 'POST', label: 'Gemini Omni', timeoutMs: 15 * 60_000,
    headers: { 'x-goog-api-key': keys.gemini(), 'Content-Type': 'application/json' },
    body: JSON.stringify(omniBody(model, job)),
  });
  const v = omniVideo(j);
  if (v?.data) return Buffer.from(v.data, 'base64');
  if (v?.uri) return download(v.uri, 'Gemini Omni', { 'x-goog-api-key': keys.gemini() });
  throw new ApiError(`Gemini Omni returned no video (status: ${(j as { status?: string }).status || 'unknown'}).`);
}

/* ---------------------------------------------------------------- fal.ai queue (Kling and others) */

export function falInput(model: string, job: VideoJob) {
  const preset = FAL_PRESETS.find((p) => p.id === model);
  const imageKey = preset?.imageKey || process.env.FAL_IMAGE_FIELD || 'image_url';
  const durations = preset?.durations || [5, 10];
  const d = durations.reduce((best, x) => (Math.abs(x - job.seconds) < Math.abs(best - job.seconds) ? x : best), durations[0]);
  const img = job.firstFrame || job.references?.[0];
  return {
    prompt: job.prompt,
    ...(img ? { [imageKey]: dataUrl(img.data, img.mime) } : {}),
    duration: preset?.durationAsString ? String(d) : d,
    ...(img ? {} : { aspect_ratio: job.aspect === '4:5' ? '9:16' : job.aspect }),
  };
}

async function fal(model: string, job: VideoJob): Promise<Buffer> {
  const headers = { Authorization: `Key ${keys.fal()}`, 'Content-Type': 'application/json' };
  const sub = await callJson<{ request_id?: string; status_url?: string; response_url?: string }>(`${falBase()}/${model}`, {
    method: 'POST', label: `fal ${model}`, headers, body: JSON.stringify(falInput(model, job)),
  });
  if (!sub.status_url || !sub.response_url) throw new ApiError('fal: queue did not return status and result URLs.');
  await poll(async () => {
    const s = await callJson<{ status?: string; queue_position?: number }>(sub.status_url!, { label: 'fal status', headers });
    if (s.status === 'COMPLETED') return true;
    if (s.status === 'FAILED' || s.status === 'ERROR') throw new ApiError(`fal: request ${s.status.toLowerCase()}.`);
    job.onProgress?.(s.status === 'IN_QUEUE' ? `fal: in queue${s.queue_position !== undefined ? ` (position ${s.queue_position})` : ''}` : 'fal: generating');
    return null;
  }, { label: 'fal', maxMinutes: 30 });
  const out = await callJson(sub.response_url, { label: 'fal result', headers });
  const url = findVideoUrl(out) || (out as { video?: { url?: string } }).video?.url;
  if (!url) throw new ApiError('fal finished but returned no video URL.');
  return download(url, 'fal');
}

export async function generateVideo(provider: VideoProvider, model: string, job: VideoJob): Promise<Buffer> {
  if (provider === 'gemini-omni') return omni(model, job);
  if (provider === 'fal') return fal(model, job);
  return seedance(model, job);
}
