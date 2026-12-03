import 'server-only';
import fs from 'fs';
import path from 'path';
import type { Concept, GenerateRequest, Generation, Project } from './types';
import { getGeneration, getProject, insertGeneration, newId, projectDir, updateGeneration } from './db';
import { generateImage, type RefImage } from './providers/image';
import { generateVideo } from './providers/video';
import { IMAGE_PROVIDERS, VIDEO_PROVIDERS, keys } from './providers/catalog';
import { keyframePrompt, scenePrompt, staticPrompt } from './prompts';
import { fitImage, poster, shrinkImage, stitch } from './media';
import { ApiError } from './http';

/* ---------------------------------------------------------------- tiny concurrency limiter */

function limiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((r) => queue.push(r));
    active++;
    try { return await fn(); } finally { active--; queue.shift()?.(); }
  };
}
const g = globalThis as unknown as { __imgLimit?: ReturnType<typeof limiter>; __vidLimit?: ReturnType<typeof limiter> };
const imgLimit = (g.__imgLimit ||= limiter(Number(process.env.MAX_PARALLEL_IMAGES || 3)));
const vidLimit = (g.__vidLimit ||= limiter(Number(process.env.MAX_PARALLEL_VIDEOS || 2)));

/* ---------------------------------------------------------------- helpers */

async function productRefs(p: Project, max = 4): Promise<RefImage[]> {
  const dir = projectDir(p.id);
  const assets = [...p.assets.filter((a) => a.kind === 'product'), ...p.assets.filter((a) => a.kind === 'logo')].slice(0, max);
  return Promise.all(assets.map(async (a) => ({ data: await shrinkImage(fs.readFileSync(path.join(dir, a.file))), mime: 'image/jpeg' })));
}

function save(projectId: string, name: string, data: Buffer) {
  fs.writeFileSync(path.join(projectDir(projectId), name), data);
  return name;
}

const SHORT: Record<string, number> = { '480p': 480, '720p': 720, '1080p': 1080 };

/* ---------------------------------------------------------------- static ads */

async function runStatic(gen: Generation, p: Project, req: GenerateRequest) {
  updateGeneration(gen.id, { status: 'running', progress: 'Generating image' });
  try {
    const refs = await productRefs(p, req.imageProvider === 'openai' ? 6 : 4);
    const img = await imgLimit(() => generateImage(req.imageProvider, gen.model, gen.prompt, refs, p.brief.aspect));
    const out = await fitImage(img.data, p.brief.aspect, 1080);
    updateGeneration(gen.id, { status: 'done', progress: '', file: save(p.id, `${gen.id}.jpg`, out) });
  } catch (e) {
    updateGeneration(gen.id, { status: 'error', progress: '', error: (e as Error).message });
  }
}

/* ---------------------------------------------------------------- video ads */

async function runScene(parent: Generation, p: Project, c: Concept, i: number, req: GenerateRequest, refs: RefImage[]): Promise<Buffer> {
  const s = c.scenes[i];
  const audio = req.audio !== false;
  let firstFrame: RefImage | undefined;
  if (!req.directReference) {
    const kfPrompt = keyframePrompt(p.brief, c, s, i);
    const kf = insertGeneration({
      id: newId(), project_id: p.id, concept_id: c.id, kind: 'keyframe', scene: i, parent: parent.id, provider: req.imageProvider,
      model: req.imageModel || IMAGE_PROVIDERS[req.imageProvider].models[0].id, prompt: kfPrompt, status: 'running', progress: 'Generating first frame', file: null, error: null, meta: {},
    });
    try {
      const img = await imgLimit(() => generateImage(req.imageProvider, kf.model, kfPrompt, refs, p.brief.aspect));
      const fitted = await fitImage(img.data, p.brief.aspect, 1080);
      updateGeneration(kf.id, { status: 'done', progress: '', file: save(p.id, `${kf.id}.jpg`, fitted) });
      firstFrame = { data: fitted, mime: 'image/jpeg' };
    } catch (e) {
      updateGeneration(kf.id, { status: 'error', progress: '', error: (e as Error).message });
      throw new ApiError(`Scene ${i + 1} first frame: ${(e as Error).message}`);
    }
  }
  const vp = req.videoProvider || 'seedance';
  const vPrompt = scenePrompt(p.brief, c, s, i, c.scenes.length, audio, Boolean(firstFrame));
  const clip = insertGeneration({
    id: newId(), project_id: p.id, concept_id: c.id, kind: 'clip', scene: i, parent: parent.id, provider: vp,
    model: req.videoModel || VIDEO_PROVIDERS[vp].models[0].id, prompt: vPrompt, status: 'queued', progress: 'Waiting for a free slot', file: null, error: null, meta: {},
  });
  try {
    const buf = await vidLimit(async () => {
      updateGeneration(clip.id, { status: 'running', progress: 'Starting' });
      return generateVideo(vp, clip.model, {
        prompt: vPrompt, firstFrame, references: firstFrame ? undefined : refs, aspect: p.brief.aspect, seconds: s.duration,
        resolution: req.resolution || '720p', audio, onProgress: (m) => updateGeneration(clip.id, { progress: m }),
      });
    });
    updateGeneration(clip.id, { status: 'done', progress: '', file: save(p.id, `${clip.id}.mp4`, buf) });
    return buf;
  } catch (e) {
    updateGeneration(clip.id, { status: 'error', progress: '', error: (e as Error).message });
    throw new ApiError(`Scene ${i + 1} video: ${(e as Error).message}`);
  }
}

async function runVideo(parent: Generation, p: Project, c: Concept, req: GenerateRequest) {
  updateGeneration(parent.id, { status: 'running', progress: `Generating ${c.scenes.length} scenes` });
  try {
    const refs = await productRefs(p, 4);
    const settled = await Promise.allSettled(c.scenes.map((_, i) => runScene(parent, p, c, i, req, refs)));
    const failed = settled.filter((x) => x.status === 'rejected') as PromiseRejectedResult[];
    if (failed.length) throw new ApiError(`${failed.length} of ${c.scenes.length} scenes failed. ${(failed[0].reason as Error).message} Retry the failed scenes from the library.`);
    updateGeneration(parent.id, { progress: 'Joining scenes' });
    await finishVideo(parent.id);
  } catch (e) {
    updateGeneration(parent.id, { status: 'error', progress: '', error: (e as Error).message });
  }
}

/** Join the parent's finished clips (in scene order) into the final video. */
export async function finishVideo(parentId: string) {
  const parent = getGeneration(parentId)!;
  const p = getProject(parent.project_id)!;
  const dir = projectDir(p.id);
  const { db } = await import('./db');
  const clips = (db.prepare("SELECT * FROM generations WHERE parent = ? AND kind = 'clip' ORDER BY scene, created_at DESC").all(parentId) as Generation[]);
  const latest = new Map<number, Generation>();
  for (const c of clips) if (!latest.has(c.scene!)) latest.set(c.scene!, c);
  const ordered = [...latest.values()].sort((a, b) => a.scene! - b.scene!);
  if (!ordered.length || ordered.some((c) => c.status !== 'done' || !c.file)) throw new ApiError('Not every scene has a finished clip yet.');
  const out = path.join(dir, `${parent.id}.mp4`);
  const short = SHORT[(parent.meta.resolution as string) || '720p'] || 720;
  await stitch(ordered.map((c) => fs.readFileSync(path.join(dir, c.file!))), p.brief.aspect, short, out);
  await poster(out, path.join(dir, `${parent.id}.jpg`)).catch(() => {});
  updateGeneration(parent.id, { status: 'done', progress: '', error: null, file: `${parent.id}.mp4` });
}

/** Retry one failed or unwanted scene, then rebuild the final video. */
export async function retryScene(parentId: string, scene: number) {
  const parent = getGeneration(parentId);
  if (!parent || parent.kind !== 'video') throw new ApiError('Video not found.');
  const p = getProject(parent.project_id)!;
  const c = p.concepts.find((x) => x.id === parent.concept_id);
  if (!c || !c.scenes[scene]) throw new ApiError('That scene no longer exists in the concept.');
  const req = parent.meta.request as GenerateRequest;
  updateGeneration(parent.id, { status: 'running', progress: `Regenerating scene ${scene + 1}`, error: null });
  (async () => {
    try {
      await runScene(parent, p, c, scene, req, await productRefs(p, 4));
      await finishVideo(parent.id);
    } catch (e) {
      updateGeneration(parent.id, { status: 'error', progress: '', error: (e as Error).message });
    }
  })();
}

/* ---------------------------------------------------------------- entry point */

export function startGeneration(projectId: string, req: GenerateRequest): Generation[] {
  const p = getProject(projectId);
  if (!p) throw new ApiError('Project not found.');
  const c = p.concepts.find((x) => x.id === req.conceptId);
  if (!c) throw new ApiError('Pick a concept first.');
  const ip = IMAGE_PROVIDERS[req.imageProvider];
  if (!ip) throw new ApiError('Unknown image provider.');
  if (!keys[ip.key]() && !(req.type === 'video' && req.directReference)) throw new ApiError(`Add the ${ip.name} API key to use it.`);
  if (!p.assets.some((a) => a.kind === 'product')) throw new ApiError('Upload at least one product photo so the ad shows the real product.');
  const imageModel = req.imageModel || ip.models[0].id;

  if (req.type === 'static') {
    const n = Math.max(1, Math.min(6, req.variations || 3));
    const gens = Array.from({ length: n }, (_, v) => insertGeneration({
      id: newId(), project_id: p.id, concept_id: c.id, kind: 'static', scene: null, parent: null, provider: req.imageProvider, model: imageModel,
      prompt: staticPrompt(p.brief, c, v, req.renderText !== false), status: 'queued', progress: 'Queued', file: null, error: null, meta: { request: req, variation: v },
    }));
    gens.forEach((gen) => void runStatic(gen, p, req));
    return gens;
  }

  const vp = req.videoProvider || 'seedance';
  const vInfo = VIDEO_PROVIDERS[vp];
  if (!vInfo) throw new ApiError('Unknown video provider.');
  if (!keys[vInfo.key]()) throw new ApiError(`Add the ${vInfo.name} API key to use it.`);
  if (!c.scenes.length) throw new ApiError('This concept has no scenes.');
  const parent = insertGeneration({
    id: newId(), project_id: p.id, concept_id: c.id, kind: 'video', scene: null, parent: null, provider: vp,
    model: req.videoModel || vInfo.models[0].id, prompt: c.storyline, status: 'queued', progress: 'Queued', file: null, error: null,
    meta: { request: { ...req, imageModel }, resolution: req.resolution || '720p', scenes: c.scenes.length },
  });
  void runVideo(parent, p, c, { ...req, imageModel });
  return [parent];
}

export async function retryStatic(id: string) {
  const gen = getGeneration(id);
  if (!gen || gen.kind !== 'static') throw new ApiError('Image not found.');
  const p = getProject(gen.project_id)!;
  void runStatic(gen, p, gen.meta.request as GenerateRequest);
}
