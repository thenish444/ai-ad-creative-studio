import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedanceBody, omniBody, falInput, findVideoUrl, omniVideo } from '../src/lib/providers/video';
import { geminiImageBody, firstInlineImage, OPENAI_SIZE } from '../src/lib/providers/image';
import { staticPrompt, scenePrompt, keyframePrompt } from '../src/lib/prompts';
import type { Brief, Concept } from '../src/lib/types';

const img = { data: Buffer.from('fake-jpeg'), mime: 'image/jpeg' };
const job = { prompt: 'Shoe on a rock', aspect: '9:16' as const, seconds: 6, resolution: '1080p' as const, audio: true };

test('Seedance body: first frame, ratio, duration and resolution limits', () => {
  const b = seedanceBody('dreamina-seedance-2-0-260128', { ...job, firstFrame: img });
  assert.equal(b.ratio, '9:16'); assert.equal(b.duration, 6); assert.equal(b.resolution, '1080p'); assert.equal(b.generate_audio, true); assert.equal(b.watermark, false);
  assert.deepEqual(b.content.map((c) => [c.type, c.role]), [['text', undefined], ['image_url', 'first_frame']]);
  assert.match((b.content[1].image_url as { url: string }).url, /^data:image\/jpeg;base64,/);
  const refs = seedanceBody('dreamina-seedance-2-0-fast-260128', { ...job, aspect: '4:5', seconds: 30, references: Array(12).fill(img) });
  assert.equal(refs.ratio, '3:4', '4:5 maps to the closest Seedance ratio');
  assert.equal(refs.duration, 15, 'clamped to 15 s'); assert.equal(refs.resolution, '720p', 'fast models top out at 720p');
  assert.equal(refs.content.filter((c) => c.role === 'reference_image').length, 9, 'max 9 reference images');
});

test('Gemini Omni body: image parts, task and format', () => {
  const b = omniBody('gemini-omni-1.1-flash', { ...job, aspect: '1:1', references: [img, img, img, img] });
  assert.equal(b.input.filter((i) => i.type === 'image').length, 3);
  assert.equal((b.input[0] as { mime_type: string }).mime_type, 'image/jpeg');
  assert.match((b.input.at(-1) as { text: string }).text, /<IMAGE_REF_0>/);
  assert.equal(b.response_format.aspect_ratio, '9:16', 'square is generated vertical then cropped');
  assert.deepEqual(b.generation_config, { video_config: { task: 'reference_to_video' } });
  const f = omniBody('gemini-omni-1.1-flash', { ...job, firstFrame: img, audio: false });
  assert.equal(f.generation_config?.video_config.task, 'image_to_video');
  assert.match((f.input.at(-1) as { text: string }).text, /No dialogue/);
});

test('fal input per model', () => {
  const k4 = falInput('kling/v4/image-to-video', { ...job, firstFrame: img, seconds: 8 });
  assert.ok('start_image_url' in k4); assert.equal(k4.duration, 10);
  const k3 = falInput('fal-ai/kling-video/v3/turbo/pro/image-to-video', { ...job, firstFrame: img, seconds: 4 });
  assert.ok('image_url' in k3); assert.equal(k3.duration, '5', 'Kling 3 takes duration as a string');
});

test('result parsing', () => {
  assert.equal(findVideoUrl({ id: 'x', status: 'succeeded', content: { video_url: 'https://cdn/x.mp4?sig=1' } }), 'https://cdn/x.mp4?sig=1');
  assert.equal(findVideoUrl({ video: { url: 'https://fal.media/out.mp4' } }), 'https://fal.media/out.mp4');
  assert.equal(findVideoUrl({ status: 'running' }), null);
  assert.deepEqual(omniVideo({ steps: [{ type: 'thought', content: [] }, { type: 'model_output', content: [{ type: 'video', data: 'AAA' }] }] }), { data: 'AAA', uri: undefined });
  assert.equal(firstInlineImage({ candidates: [{ content: { parts: [{ text: 'here' }, { inlineData: { mimeType: 'image/png', data: Buffer.from('png').toString('base64') } }] } }] })!.data.toString(), 'png');
  assert.equal(firstInlineImage({ candidates: [{ finishReason: 'SAFETY' }] }), null);
});

test('image request shapes', () => {
  const g = geminiImageBody('make it', [img], '4:5');
  assert.equal(g.generationConfig.imageConfig.aspectRatio, '4:5');
  assert.ok('inlineData' in g.contents[0].parts[0]);
  assert.equal(OPENAI_SIZE['9:16'], '1024x1536');
});

const brief: Brief = { product: 'Wool Runner', brand: 'Sole', details: 'Merino', audience: 'runners', objective: 'Sales', offer: '20% off', cta: 'Shop now', tone: 'Warm', language: 'Hindi', aspect: '9:16', rules: 'No medical claims' };
const concept: Concept = { id: 'c', angle: 'Demo', hook: 'Drop test', storyline: 's', headline: 'Walk on clouds', source: 'ai', scenes: [{ duration: 5, visual: 'Shoe on rock', motion: 'push in', onScreen: 'Light', voiceover: 'Meet the runner' }, { duration: 5, visual: 'Running', motion: 'track', onScreen: '', voiceover: '' }] };

test('prompts keep the product and the brief', () => {
  const st = staticPrompt(brief, concept, 1, true);
  assert.match(st, /Reproduce it exactly/); assert.match(st, /"Walk on clouds"/); assert.match(st, /"20% off"/); assert.match(st, /in Hindi/); assert.match(st, /Variation 2/); assert.match(st, /No medical claims/);
  assert.match(staticPrompt(brief, concept, 0, false), /Do not add any text/);
  assert.match(keyframePrompt(brief, concept, concept.scenes[0], 0), /No text, captions/);
  const sp = scenePrompt(brief, concept, concept.scenes[0], 0, 2, true, true);
  assert.match(sp, /says exactly: "Meet the runner"/); assert.match(sp, /hook/);
  assert.match(scenePrompt(brief, concept, concept.scenes[1], 1, 2, true, true), /final shot/);
  assert.match(scenePrompt(brief, concept, concept.scenes[1], 1, 2, false, true), /No speech/);
});
