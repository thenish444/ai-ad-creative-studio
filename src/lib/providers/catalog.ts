import { env, HOSTED, PORTAL_PUBLIC_URL } from '../hosted';
import type { ImageProvider, VideoProvider } from '../types';

/** Which keys are set. Keys only ever live in the server environment. */
export const keys = {
  gemini: () => env('GEMINI_API_KEY'),
  openai: () => env('OPENAI_API_KEY'),
  anthropic: () => env('ANTHROPIC_API_KEY'),
  ark: () => env('ARK_API_KEY'),
  fal: () => env('FAL_KEY'),
};

export const geminiBase = () => (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
export const openaiBase = () => (process.env.OPENAI_BASE_URL || 'https://api.openai.com').replace(/\/+$/, '');
export const anthropicBase = () => (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
export const falBase = () => (process.env.FAL_QUEUE_URL || 'https://queue.fal.run').replace(/\/+$/, '');
export const arkBase = () => (process.env.ARK_BASE_URL || 'https://ark.ap-southeast.bytepluses.com').replace(/\/+$/, '');

export type ModelOption = { id: string; label: string; note?: string };

export const IMAGE_PROVIDERS: Record<ImageProvider, { name: string; key: keyof typeof keys; models: ModelOption[]; keyUrl: string }> = {
  gemini: {
    name: 'Google Nano Banana', key: 'gemini', keyUrl: 'https://aistudio.google.com/apikey',
    models: [
      { id: 'gemini-3.1-flash-image', label: 'Nano Banana 2 (fast)' },
      { id: 'gemini-3-pro-image', label: 'Nano Banana Pro (best text and detail)' },
    ],
  },
  openai: {
    name: 'OpenAI GPT Image', key: 'openai', keyUrl: 'https://platform.openai.com/api-keys',
    models: [{ id: 'gpt-image-2', label: 'GPT Image 2' }],
  },
  seedream: {
    name: 'ByteDance Seedream', key: 'ark', keyUrl: 'https://console.byteplus.com/ark/region:ark+ap-southeast-1/apikey',
    models: [{ id: 'seedream-5-0-260128', label: 'Seedream 5.0' }],
  },
};

export type FalPreset = ModelOption & { imageKey: string; durations: number[]; durationAsString?: boolean };

export const FAL_PRESETS: FalPreset[] = [
  { id: 'kling/v4/image-to-video', label: 'Kling 4.0', imageKey: 'start_image_url', durations: [5, 10] },
  { id: 'fal-ai/kling-video/v3/turbo/pro/image-to-video', label: 'Kling 3.0 Turbo Pro (1080p)', imageKey: 'image_url', durations: [5, 10], durationAsString: true },
  { id: 'fal-ai/kling-video/v3/turbo/standard/image-to-video', label: 'Kling 3.0 Turbo Standard (720p, cheaper)', imageKey: 'image_url', durations: [5, 10], durationAsString: true },
];

export const VIDEO_PROVIDERS: Record<VideoProvider, { name: string; key: keyof typeof keys; models: ModelOption[]; keyUrl: string; note: string }> = {
  seedance: {
    name: 'ByteDance Seedance', key: 'ark', keyUrl: 'https://console.byteplus.com/ark/region:ark+ap-southeast-1/apikey',
    note: '4–15 s per scene, native audio, all aspect ratios. Needs a Seedance resource pack on BytePlus.',
    models: [
      { id: 'dreamina-seedance-2-0-260128', label: 'Seedance 2.0' },
      { id: 'dreamina-seedance-2-0-fast-260128', label: 'Seedance 2.0 Fast (480p/720p, cheaper)' },
      { id: 'dreamina-seedance-2-5-260628', label: 'Seedance 2.5' },
    ],
  },
  'gemini-omni': {
    name: 'Google Gemini Omni', key: 'gemini', keyUrl: 'https://aistudio.google.com/apikey',
    note: 'Up to ~10 s per scene with native audio. 9:16 or 16:9 (1:1 and 4:5 are cropped).',
    models: [{ id: 'gemini-omni-1.1-flash', label: 'Gemini Omni Flash' }],
  },
  fal: {
    name: 'Kling and more (fal.ai)', key: 'fal', keyUrl: 'https://fal.ai/dashboard/keys',
    note: 'One fal.ai key for Kling and other video models. 5 or 10 s per scene.',
    models: FAL_PRESETS,
  },
};

const KEY_ANCHOR: Record<keyof typeof keys, string> = { gemini: 'gemini', openai: 'openai', anthropic: 'anthropic', ark: 'byteplus', fal: 'fal' };
/** Hosted mode: where to add a missing key. Self-hosted: empty (the UI says to set it in .env). */
const addKeyUrl = (k: keyof typeof keys) => (HOSTED ? `${PORTAL_PUBLIC_URL}/keys#${KEY_ANCHOR[k]}` : '');

export function providerStatus() {
  const img = Object.fromEntries(Object.entries(IMAGE_PROVIDERS).map(([id, p]) => [id, { ...p, ready: Boolean(keys[p.key]()), addKeyUrl: addKeyUrl(p.key) }])) as Record<ImageProvider, (typeof IMAGE_PROVIDERS)[ImageProvider] & { ready: boolean; note?: string; addKeyUrl: string }>;
  const vid = Object.fromEntries(Object.entries(VIDEO_PROVIDERS).map(([id, p]) => [id, { ...p, ready: Boolean(keys[p.key]()), addKeyUrl: addKeyUrl(p.key) }])) as Record<VideoProvider, (typeof VIDEO_PROVIDERS)[VideoProvider] & { ready: boolean; addKeyUrl: string }>;
  const story = keys.gemini() ? 'gemini' : keys.anthropic() ? 'anthropic' : keys.openai() ? 'openai' : '';
  return { image: img, video: vid, story, analyzeVideo: Boolean(keys.gemini()), hosted: HOSTED, keysUrl: HOSTED ? `${PORTAL_PUBLIC_URL}/keys` : '' };
}
