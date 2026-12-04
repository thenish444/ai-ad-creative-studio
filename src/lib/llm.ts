import 'server-only';
import { env } from './hosted';
import type { Brief, Concept } from './types';
import { anthropicBase, geminiBase, keys, openaiBase } from './providers/catalog';
import { ApiError, call, callJson, sleep } from './http';
import { normalizeConcepts, parseJsonLoose, STORY_SYSTEM, storyPrompt } from './llm-pure';
export { parseJsonLoose };

const TEXT_MODEL = {
  gemini: () => env('STORY_MODEL_GEMINI') || 'gemini-flash-latest',
  anthropic: () => env('STORY_MODEL_ANTHROPIC') || 'claude-sonnet-5-5',
  openai: () => env('STORY_MODEL_OPENAI') || 'gpt-5-mini',
};

export function storyProvider(): 'gemini' | 'anthropic' | 'openai' | null {
  const pref = env('STORY_PROVIDER') as 'gemini' | 'anthropic' | 'openai' | undefined;
  if (pref && keys[pref]()) return pref;
  return keys.gemini() ? 'gemini' : keys.anthropic() ? 'anthropic' : keys.openai() ? 'openai' : null;
}

export async function complete(system: string, user: string, parts: Record<string, unknown>[] = []): Promise<string> {
  const p = storyProvider();
  if (!p) throw new ApiError('Add GEMINI_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY to write storylines with AI.');
  if (p === 'gemini') {
    const j = await callJson<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(`${geminiBase()}/v1beta/models/${TEXT_MODEL.gemini()}:generateContent`, {
      method: 'POST', label: 'Gemini', timeoutMs: 240_000, headers: { 'x-goog-api-key': keys.gemini(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [...parts, { text: user }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.9 } }),
    });
    return (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('');
  }
  if (p === 'anthropic') {
    const j = await callJson<{ content?: { text?: string }[] }>(`${anthropicBase()}/v1/messages`, {
      method: 'POST', label: 'Claude', timeoutMs: 240_000, headers: { 'x-api-key': keys.anthropic(), 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: TEXT_MODEL.anthropic(), max_tokens: 8000, system, messages: [{ role: 'user', content: user }] }),
    });
    return (j.content || []).map((c) => c.text || '').join('');
  }
  const j = await callJson<{ choices?: { message?: { content?: string } }[] }>(`${openaiBase()}/v1/chat/completions`, {
    method: 'POST', label: 'OpenAI', timeoutMs: 240_000, headers: { Authorization: `Bearer ${keys.openai()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: TEXT_MODEL.openai(), response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  return j.choices?.[0]?.message?.content || '';
}

/* ---------------------------------------------------------------- storylines */



export async function writeConcepts(b: Brief, count: number, targetSeconds: number, sceneRange: [number, number]): Promise<Concept[]> {
  const text = await complete(STORY_SYSTEM, storyPrompt(b, count, targetSeconds, sceneRange, b.referenceNotes));
  const concepts = normalizeConcepts(parseJsonLoose(text), sceneRange);
  if (!concepts.length) throw new ApiError('The AI returned no usable concepts. Add more product details and try again.');
  return concepts;
}

/* ---------------------------------------------------------------- reference video analysis (Gemini) */

async function uploadToGemini(buf: Buffer, mime: string, name: string): Promise<string> {
  const start = await call(`${geminiBase()}/upload/v1beta/files`, {
    method: 'POST', label: 'Gemini upload',
    headers: {
      'x-goog-api-key': keys.gemini(), 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(buf.length), 'X-Goog-Upload-Header-Content-Type': mime, 'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: name } }),
  });
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!uploadUrl) throw new ApiError('Gemini upload: no upload URL returned.');
  const done = await callJson<{ file?: { uri: string; name: string; state?: string } }>(uploadUrl, {
    method: 'POST', label: 'Gemini upload', timeoutMs: 600_000,
    headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize', 'Content-Length': String(buf.length) },
    body: new Uint8Array(buf),
  });
  const file = done.file!;
  for (let i = 0; i < 60 && file.state !== 'ACTIVE'; i++) {
    await sleep(3000);
    const s = await callJson<{ state?: string }>(`${geminiBase()}/v1beta/${file.name}`, { label: 'Gemini upload', headers: { 'x-goog-api-key': keys.gemini() } });
    file.state = s.state;
    if (s.state === 'FAILED') throw new ApiError('Gemini could not process this video.');
  }
  return file.uri;
}

export async function analyzeReference(buf: Buffer, mime: string, name: string): Promise<string> {
  if (!keys.gemini()) throw new ApiError('Reference video analysis uses Gemini. Add GEMINI_API_KEY, or describe the reference in the brief instead.');
  const part = buf.length <= 18 * 1024 * 1024
    ? { inlineData: { mimeType: mime, data: buf.toString('base64') } }
    : { fileData: { mimeType: mime, fileUri: await uploadToGemini(buf, mime, name) } };
  const j = await callJson<{ candidates?: { content?: { parts?: { text?: string }[] } }[] }>(`${geminiBase()}/v1beta/models/${TEXT_MODEL.gemini()}:generateContent`, {
    method: 'POST', label: 'Gemini', timeoutMs: 300_000, headers: { 'x-goog-api-key': keys.gemini(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [part, { text: 'You are a performance creative strategist. Break this ad down so a team can make a new ad in the same style for a different product. Cover: hook (first 2 seconds), structure and pacing (scene by scene with timings), camera and lighting style, on-screen text style, voiceover tone, music/sound, and the CTA. Be concise: bullet points, under 220 words. Do not describe the brand or product itself.' }] }],
    }),
  });
  const text = (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('').trim();
  if (!text) throw new ApiError('Gemini returned no analysis for this video.');
  return text;
}
