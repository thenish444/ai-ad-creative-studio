import type { Aspect, ImageProvider } from '../types';
import { arkBase, geminiBase, keys, openaiBase } from './catalog';
import { ApiError, call, callJson, dataUrl, download } from '../http';

export type RefImage = { data: Buffer; mime: string };
export type ImageResult = { data: Buffer; mime: string };

/** Nano Banana: generateContent with the product photos as inline parts. */
export function geminiImageBody(prompt: string, refs: RefImage[], aspect: Aspect) {
  return {
    contents: [{ role: 'user', parts: [...refs.map((r) => ({ inlineData: { mimeType: r.mime, data: r.data.toString('base64') } })), { text: prompt }] }],
    generationConfig: { responseModalities: ['IMAGE', 'TEXT'], imageConfig: { aspectRatio: aspect } },
  };
}

export function firstInlineImage(j: unknown): ImageResult | null {
  const cands = (j as { candidates?: { content?: { parts?: { inlineData?: { mimeType: string; data: string }; inline_data?: { mime_type: string; data: string } }[] } }[] }).candidates || [];
  for (const c of cands) for (const p of c.content?.parts || []) {
    const d = p.inlineData || (p.inline_data && { mimeType: p.inline_data.mime_type, data: p.inline_data.data });
    if (d?.data) return { data: Buffer.from(d.data, 'base64'), mime: d.mimeType || 'image/png' };
  }
  return null;
}

async function gemini(model: string, prompt: string, refs: RefImage[], aspect: Aspect): Promise<ImageResult> {
  const j = await callJson(`${geminiBase()}/v1beta/models/${model}:generateContent`, {
    method: 'POST', label: 'Nano Banana', timeoutMs: 180_000,
    headers: { 'x-goog-api-key': keys.gemini(), 'Content-Type': 'application/json' },
    body: JSON.stringify(geminiImageBody(prompt, refs, aspect)),
  });
  const img = firstInlineImage(j);
  if (!img) {
    const reason = (j as { candidates?: { finishReason?: string }[]; promptFeedback?: { blockReason?: string } });
    throw new ApiError(`Nano Banana returned no image (${reason.promptFeedback?.blockReason || reason.candidates?.[0]?.finishReason || 'no reason given'}). Try rewording the scene.`);
  }
  return img;
}

/** OpenAI GPT Image sizes closest to each aspect ratio (cropped exactly afterwards). */
export const OPENAI_SIZE: Record<Aspect, string> = { '9:16': '1024x1536', '4:5': '1024x1536', '1:1': '1024x1024', '16:9': '1536x1024' };

async function openai(model: string, prompt: string, refs: RefImage[], aspect: Aspect): Promise<ImageResult> {
  let j: { data?: { b64_json?: string; url?: string }[] };
  if (refs.length) {
    const fd = new FormData();
    fd.append('model', model);
    fd.append('prompt', prompt);
    fd.append('size', OPENAI_SIZE[aspect]);
    fd.append('quality', 'high');
    refs.slice(0, 16).forEach((r, i) => fd.append('image[]', new Blob([new Uint8Array(r.data)], { type: r.mime }), `ref${i}.${r.mime.split('/')[1] || 'png'}`));
    j = await callJson(`${openaiBase()}/v1/images/edits`, { method: 'POST', label: 'GPT Image', timeoutMs: 300_000, headers: { Authorization: `Bearer ${keys.openai()}` }, body: fd });
  } else {
    j = await callJson(`${openaiBase()}/v1/images/generations`, {
      method: 'POST', label: 'GPT Image', timeoutMs: 300_000,
      headers: { Authorization: `Bearer ${keys.openai()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, size: OPENAI_SIZE[aspect], quality: 'high' }),
    });
  }
  const d = j.data?.[0];
  if (d?.b64_json) return { data: Buffer.from(d.b64_json, 'base64'), mime: 'image/png' };
  if (d?.url) return { data: await download(d.url, 'GPT Image'), mime: 'image/png' };
  throw new ApiError('GPT Image returned no image.');
}

async function seedream(model: string, prompt: string, refs: RefImage[], aspect: Aspect): Promise<ImageResult> {
  const j = await callJson<{ data?: { b64_json?: string; url?: string }[] }>(`${arkBase()}/api/v3/images/generations`, {
    method: 'POST', label: 'Seedream', timeoutMs: 300_000,
    headers: { Authorization: `Bearer ${keys.ark()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, prompt: `${prompt}\nAspect ratio ${aspect}.`, size: '2K', response_format: 'b64_json', watermark: false,
      ...(refs.length ? { image: refs.slice(0, 10).map((r) => dataUrl(r.data, r.mime)) } : {}),
    }),
  });
  const d = j.data?.[0];
  if (d?.b64_json) return { data: Buffer.from(d.b64_json, 'base64'), mime: 'image/jpeg' };
  if (d?.url) return { data: await download(d.url, 'Seedream'), mime: 'image/jpeg' };
  throw new ApiError('Seedream returned no image.');
}

export async function generateImage(provider: ImageProvider, model: string, prompt: string, refs: RefImage[], aspect: Aspect): Promise<ImageResult> {
  if (provider === 'openai') return openai(model, prompt, refs, aspect);
  if (provider === 'seedream') return seedream(model, prompt, refs, aspect);
  return gemini(model, prompt, refs, aspect);
}

export { call };
