export type Aspect = '9:16' | '1:1' | '4:5' | '16:9';

export type Asset = { id: string; kind: 'product' | 'reference' | 'logo'; file: string; name: string; mime: string; size: number };

export type Brief = {
  product: string;
  brand: string;
  productUrl?: string;
  details: string;
  audience: string;
  objective: string;
  offer: string;
  cta: string;
  tone: string;
  language: string;
  aspect: Aspect;
  /** What to avoid or must-haves (claims, colours, words). */
  rules: string;
  /** Notes from analysing the reference videos. */
  referenceNotes?: string;
};

export type Scene = {
  /** Seconds. */
  duration: number;
  /** What the camera sees. */
  visual: string;
  /** Camera and motion direction. */
  motion: string;
  /** Text burned on screen (optional). */
  onScreen: string;
  /** Voiceover or dialogue line (optional). */
  voiceover: string;
};

export type Concept = {
  id: string;
  angle: string;
  hook: string;
  storyline: string;
  headline: string;
  scenes: Scene[];
  /** Written by AI or by the user. */
  source: 'ai' | 'user';
};

export type Project = {
  id: string;
  name: string;
  brief: Brief;
  assets: Asset[];
  concepts: Concept[];
  created_at: string;
  updated_at: string;
};

export type GenKind = 'static' | 'keyframe' | 'clip' | 'video';
export type GenStatus = 'queued' | 'running' | 'done' | 'error';

export type Generation = {
  id: string;
  project_id: string;
  concept_id: string;
  kind: GenKind;
  /** Scene index for keyframes and clips. */
  scene: number | null;
  /** Parent video generation for keyframes and clips. */
  parent: string | null;
  provider: string;
  model: string;
  prompt: string;
  status: GenStatus;
  progress: string;
  file: string | null;
  error: string | null;
  meta: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type ImageProvider = 'gemini' | 'openai' | 'seedream';
export type VideoProvider = 'seedance' | 'gemini-omni' | 'fal';

export type GenerateRequest = {
  conceptId: string;
  type: 'static' | 'video';
  imageProvider: ImageProvider;
  imageModel?: string;
  /** Static: how many variations (1–6). */
  variations?: number;
  /** Static: let the model draw the headline and CTA on the image. */
  renderText?: boolean;
  videoProvider?: VideoProvider;
  videoModel?: string;
  resolution?: '480p' | '720p' | '1080p';
  audio?: boolean;
  /** Video: skip keyframes and send product photos straight to the video model as references. */
  directReference?: boolean;
};
