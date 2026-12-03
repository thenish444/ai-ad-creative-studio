import type { Aspect, Brief, Concept, Scene } from './types';

const ASPECT_WORDS: Record<Aspect, string> = {
  '9:16': 'vertical 9:16 full-screen mobile format (Reels, Stories, TikTok); keep the product and faces out of the top 14% and bottom 20%',
  '4:5': 'portrait 4:5 feed format',
  '1:1': 'square 1:1 feed format',
  '16:9': 'horizontal 16:9 format',
};

const PRODUCT_LOCK = 'The attached photos show the real product. Reproduce it exactly: same shape, proportions, colours, materials, label, logo and packaging text. Do not redesign, rename or add features to it.';

/** Static ad image prompt. */
export function staticPrompt(b: Brief, c: Concept, variation: number, renderText: boolean): string {
  const scene = c.scenes[Math.min(variation, c.scenes.length - 1)] || c.scenes[0];
  const lines = [
    `Create a high-converting ${ASPECT_WORDS[b.aspect]} ad image for ${b.brand ? `${b.brand} ` : ''}${b.product}.`,
    PRODUCT_LOCK,
    `Concept: ${c.angle}. ${c.hook}`,
    `Scene: ${scene.visual}`,
    `Style: ${b.tone}. Photorealistic commercial photography, crisp product focus, natural lighting, scroll-stopping composition with one clear focal point.`,
    b.audience ? `Made for: ${b.audience}.` : '',
    renderText
      ? `Add clean, legible ad typography in ${b.language}: headline "${c.headline || scene.onScreen}"${b.offer ? `, offer "${b.offer}"` : ''}${b.cta ? `, and a CTA button "${b.cta}"` : ''}. Spell every word exactly as given. Keep text large, high-contrast and away from the edges. No other text.`
      : 'Do not add any text, captions, logos, watermarks or UI to the image.',
    b.rules ? `Brand rules: ${b.rules}` : '',
    variation > 0 ? `Variation ${variation + 1}: use a different camera angle and composition from the other variations.` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

/** First-frame image for a video scene. */
export function keyframePrompt(b: Brief, c: Concept, s: Scene, index: number): string {
  return [
    `Create the opening frame of scene ${index + 1} of a short ${ASPECT_WORDS[b.aspect]} video ad for ${b.brand ? `${b.brand} ` : ''}${b.product}.`,
    PRODUCT_LOCK,
    `Frame: ${s.visual}`,
    `Style: ${b.tone}. Photorealistic, cinematic commercial look, consistent lighting and colour grade with the rest of the ad (${c.angle}).`,
    'No text, captions, logos, watermarks or UI in the image.',
    b.rules ? `Brand rules: ${b.rules}` : '',
  ].filter(Boolean).join('\n');
}

/** Motion prompt for one scene. On-screen text is described but left to editors, because video models misspell text. */
export function scenePrompt(b: Brief, c: Concept, s: Scene, index: number, total: number, audio: boolean, withFirstFrame: boolean): string {
  const vo = s.voiceover?.trim();
  return [
    withFirstFrame ? 'Animate this first frame as one continuous shot.' : `${s.visual}`,
    `Camera and motion: ${s.motion || 'slow push-in'}.`,
    withFirstFrame ? `What happens: ${s.visual}` : '',
    'Keep the product exactly as shown; no morphing, no new logos or text, no extra products.',
    index === 0 ? 'This is the hook: make the first second visually striking.' : '',
    index === total - 1 && b.cta ? `This is the final shot: end on the product, clearly visible.` : '',
    audio && vo ? `Voiceover in ${b.language}, ${b.tone.toLowerCase()} tone, says exactly: "${vo}"` : '',
    audio && !vo ? 'Sound: fitting ambient sound and subtle music, no speech.' : '',
    !audio ? 'No speech.' : '',
    `Style: ${b.tone}, photorealistic commercial video, ${c.angle}.`,
  ].filter(Boolean).join(' ');
}

export function totalSeconds(c: Concept) {
  return c.scenes.reduce((s, x) => s + x.duration, 0);
}
