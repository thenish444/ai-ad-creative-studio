import crypto from 'crypto';
import type { Brief, Concept, Scene } from './types';

class JsonError extends Error {}
const newId = (n = 4) => crypto.randomBytes(n).toString('hex');

export function parseJsonLoose(text: string): unknown {
  const t = text.replace(/```(?:json)?/g, '').trim();
  try { return JSON.parse(t); } catch { /* keep going */ }
  const s = t.indexOf('{'), e = t.lastIndexOf('}');
  if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1));
  throw new JsonError('The AI reply was not valid JSON. Try again.');
}

export const STORY_SYSTEM = `You are a senior performance creative strategist writing short-form ads for Meta (Reels, Stories, Feed), TikTok and YouTube Shorts.
Write ads that sell through specifics, not adjectives.
- The first 2 seconds must stop the scroll: a visual pattern-break, a bold claim the product can back, a problem shown on screen, or a result. Never open on a logo.
- Show the product clearly by the second scene, the way the photos show it. Do not invent features, ingredients, certifications, prices or results that are not in the brief.
- Design for sound-off: key message as short on-screen text (max 6 words per scene).
- Voiceover lines must sound like a real person speaking, in the requested language. Max 14 words per scene.
- End with the offer (if any) and the CTA.
- Each scene is ONE continuous shot that a video model can generate: describe subject, setting, lighting, camera framing and a single clear motion. No cuts inside a scene, no split screens, no on-screen UI.
- Keep people generic (no celebrities, no real names). Avoid medical, financial or before/after claims that break Meta ad policy.
Return JSON only.`;

export function storyPrompt(b: Brief, count: number, targetSeconds: number, sceneRange: [number, number], refNotes?: string) {
  return `Brief
Product: ${b.product}
Brand: ${b.brand}
Details: ${b.details || '—'}
Audience: ${b.audience || '—'}
Objective: ${b.objective}
Offer: ${b.offer || 'none'}
CTA: ${b.cta}
Tone: ${b.tone}
Language for voiceover and on-screen text: ${b.language}
Format: ${b.aspect}
Rules from the brand: ${b.rules || 'none'}
${refNotes ? `Reference ads to learn from (structure and style only, don't copy):\n${refNotes}\n` : ''}
Write ${count} different concepts, each built on a different angle (e.g. problem/solution, demo, social proof moment, comparison, unboxing, routine, myth-buster).
Each video should total about ${targetSeconds} seconds, using scenes of ${sceneRange[0]}–${sceneRange[1]} seconds.

JSON shape:
{"concepts":[{"angle":"short name","hook":"what happens in the first 2 seconds","storyline":"2–3 sentence summary","headline":"max 7 words for a static ad","scenes":[{"duration":5,"visual":"subject, setting, lighting, framing","motion":"one camera or subject movement","onScreen":"short text or empty","voiceover":"line or empty"}]}]}`;
}

export function normalizeConcepts(raw: unknown, sceneRange: [number, number]): Concept[] {
  const list = ((raw as { concepts?: unknown[] }).concepts || (Array.isArray(raw) ? raw : [])) as Record<string, unknown>[];
  return list.map((c) => ({
    id: newId(4),
    angle: String(c.angle || 'Concept').slice(0, 80),
    hook: String(c.hook || '').slice(0, 400),
    storyline: String(c.storyline || '').slice(0, 1200),
    headline: String(c.headline || '').slice(0, 80),
    source: 'ai' as const,
    scenes: ((c.scenes as Record<string, unknown>[]) || []).slice(0, 8).map((s): Scene => ({
      duration: Math.max(sceneRange[0], Math.min(sceneRange[1], Math.round(Number(s.duration) || sceneRange[0]))),
      visual: String(s.visual || '').slice(0, 800),
      motion: String(s.motion || '').slice(0, 300),
      onScreen: String(s.onScreen || s.on_screen || '').slice(0, 80),
      voiceover: String(s.voiceover || '').slice(0, 300),
    })).filter((s) => s.visual),
  })).filter((c) => c.scenes.length);
}

