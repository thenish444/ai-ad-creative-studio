import 'server-only';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import ffmpegPath from 'ffmpeg-static';
import type { Aspect } from './types';

const FFMPEG = process.env.FFMPEG_PATH || (ffmpegPath as unknown as string) || 'ffmpeg';

function run(args: string[], timeoutMs = 600_000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 }, (err, _out, stderr) => {
      if (err) reject(new Error(`ffmpeg: ${stderr?.toString().trim().split('\n').slice(-3).join(' ') || err.message}`));
      else resolve(stderr?.toString() || '');
    });
  });
}

/** Output size for an aspect ratio. `short` is the short side in pixels. */
export function dims(aspect: Aspect, short = 1080): { w: number; h: number } {
  const even = (n: number) => Math.round(n / 2) * 2;
  if (aspect === '9:16') return { w: short, h: even((short * 16) / 9) };
  if (aspect === '16:9') return { w: even((short * 16) / 9), h: short };
  if (aspect === '4:5') return { w: short, h: even((short * 5) / 4) };
  return { w: short, h: short };
}

const tmp = (ext: string) => path.join(os.tmpdir(), `studio-${process.pid}-${Math.random().toString(36).slice(2)}.${ext}`);

/** Scale and centre-crop an image to exactly fill the aspect ratio. Returns JPEG. */
export async function fitImage(input: Buffer, aspect: Aspect, short = 1080): Promise<Buffer> {
  const { w, h } = dims(aspect, short);
  const i = tmp('img'), o = tmp('jpg');
  fs.writeFileSync(i, input);
  try {
    await run(['-i', i, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`, '-frames:v', '1', '-q:v', '2', o]);
    return fs.readFileSync(o);
  } finally { fs.rmSync(i, { force: true }); fs.rmSync(o, { force: true }); }
}

/** Shrink a reference photo so API payloads stay small (long side ≤ max). Returns JPEG. */
export async function shrinkImage(input: Buffer, max = 1536): Promise<Buffer> {
  const i = tmp('img'), o = tmp('jpg');
  fs.writeFileSync(i, input);
  try {
    await run(['-i', i, '-vf', `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease`, '-frames:v', '1', '-q:v', '3', o]);
    return fs.readFileSync(o);
  } catch { return input; } finally { fs.rmSync(i, { force: true }); fs.rmSync(o, { force: true }); }
}

/** Does this clip have an audio stream? */
async function hasAudio(file: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(FFMPEG, ['-hide_banner', '-i', file], (_e, _o, stderr) => resolve(/Stream #.*Audio:/.test(stderr?.toString() || '')));
  });
}

/**
 * Normalise clips to one size, frame rate and audio format, then join them.
 * Clips without sound get silence so the joined file always has an audio track.
 */
export async function stitch(clips: Buffer[], aspect: Aspect, short: number, outFile: string): Promise<void> {
  const { w, h } = dims(aspect, short);
  const vf = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=30,format=yuv420p,setsar=1`;
  const enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2'];
  const files = clips.map((c) => { const f = tmp('mp4'); fs.writeFileSync(f, c); return f; });
  const fixed: string[] = [];
  const list = tmp('txt');
  try {
    // 1. Every clip → same size, frame rate and codecs, with an audio track (silence if it had none).
    for (const f of files) {
      const o = tmp('mp4');
      if (await hasAudio(f)) await run(['-i', f, '-vf', vf, ...enc, o]);
      else await run(['-i', f, '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-map', '0:v', '-map', '1:a', '-shortest', '-vf', vf, ...enc, o]);
      fixed.push(o);
    }
    // 2. Join without re-encoding.
    fs.writeFileSync(list, fixed.map((f) => `file '${f}'`).join('\n'));
    await run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', outFile]);
  } finally {
    [...files, ...fixed, list].forEach((f) => fs.rmSync(f, { force: true }));
  }
}

/** Grab a poster frame from a video. */
export async function poster(videoFile: string, out: string) {
  await run(['-ss', '0.5', '-i', videoFile, '-frames:v', '1', '-q:v', '3', out]).catch(() => run(['-i', videoFile, '-frames:v', '1', '-q:v', '3', out]));
}
