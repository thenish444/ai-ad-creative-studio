import 'server-only';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Brief, Generation, Project } from './types';
import { userDataDir } from './hosted';

const BASE_DIR = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || './data');
export const DATA_ROOT = BASE_DIR;

/** This user's data folder (hosted mode: one per user; self-hosted: DATA_DIR). */
export function dataDir() {
  return userDataDir(BASE_DIR);
}
export function filesDir() {
  return path.join(dataDir(), 'files');
}

const g = globalThis as unknown as { __studioDbs?: Map<string, Database.Database> };
const dbs = (g.__studioDbs ||= new Map());

function open(dir: string): Database.Database {
  const hit = dbs.get(dir);
  if (hit) return hit;
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
  const d = new Database(path.join(dir, 'studio.db'));
  d.pragma('journal_mode = WAL');
  d.exec(`
    CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT, brief TEXT, assets TEXT, concepts TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE IF NOT EXISTS generations (
      id TEXT PRIMARY KEY, project_id TEXT, concept_id TEXT, kind TEXT, scene INTEGER, parent TEXT, provider TEXT, model TEXT,
      prompt TEXT, status TEXT, progress TEXT, file TEXT, error TEXT, meta TEXT, created_at TEXT, updated_at TEXT
    );
    CREATE INDEX IF NOT EXISTS gen_project ON generations(project_id);
  `);
  // Anything left running by a restart can't finish; mark it so it can be retried.
  d.prepare("UPDATE generations SET status = 'error', error = 'Interrupted by a server restart. Retry it.' WHERE status IN ('queued', 'running')").run();
  dbs.set(dir, d);
  return d;
}

/** The database for the current user. A proxy so existing `db.prepare(...)` calls stay as they are. */
export const db = new Proxy({} as Database.Database, {
  get(_t, prop) {
    const d = open(dataDir()) as unknown as Record<string | symbol, unknown>;
    const v = d[prop];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(d) : v;
  },
});

/** Close a user's database (before their folder is deleted). */
export function closeDb(dir: string) {
  const d = dbs.get(dir);
  if (d) { d.close(); dbs.delete(dir); }
}

export const now = () => new Date().toISOString();
export const newId = (n = 6) => crypto.randomBytes(n).toString('hex');

export const EMPTY_BRIEF: Brief = {
  product: '', brand: '', details: '', audience: '', objective: 'Sales', offer: '', cta: 'Shop now',
  tone: 'Confident, warm, specific', language: 'English', aspect: '9:16', rules: '',
};

function rowToProject(r: Record<string, string>): Project {
  return { id: r.id, name: r.name, brief: { ...EMPTY_BRIEF, ...JSON.parse(r.brief) }, assets: JSON.parse(r.assets), concepts: JSON.parse(r.concepts), created_at: r.created_at, updated_at: r.updated_at };
}

export function listProjects(): Project[] {
  return (db.prepare('SELECT * FROM projects ORDER BY updated_at DESC').all() as Record<string, string>[]).map(rowToProject);
}
export function getProject(id: string): Project | undefined {
  const r = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Record<string, string> | undefined;
  return r ? rowToProject(r) : undefined;
}
export function createProject(name: string): Project {
  const p: Project = { id: newId(), name, brief: { ...EMPTY_BRIEF, product: name }, assets: [], concepts: [], created_at: now(), updated_at: now() };
  db.prepare('INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?, ?)').run(p.id, p.name, JSON.stringify(p.brief), '[]', '[]', p.created_at, p.updated_at);
  fs.mkdirSync(path.join(filesDir(), p.id), { recursive: true });
  return p;
}
export function saveProject(p: Project) {
  db.prepare('UPDATE projects SET name = ?, brief = ?, assets = ?, concepts = ?, updated_at = ? WHERE id = ?')
    .run(p.name, JSON.stringify(p.brief), JSON.stringify(p.assets), JSON.stringify(p.concepts), now(), p.id);
}
export function deleteProject(id: string) {
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  db.prepare('DELETE FROM generations WHERE project_id = ?').run(id);
  fs.rmSync(path.join(filesDir(), id), { recursive: true, force: true });
}

function rowToGen(r: Record<string, unknown>): Generation {
  return { ...(r as unknown as Generation), meta: JSON.parse((r.meta as string) || '{}') };
}
export function listGenerations(projectId: string): Generation[] {
  return (db.prepare('SELECT * FROM generations WHERE project_id = ? ORDER BY created_at DESC').all(projectId) as Record<string, unknown>[]).map(rowToGen);
}
export function getGeneration(id: string): Generation | undefined {
  const r = db.prepare('SELECT * FROM generations WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? rowToGen(r) : undefined;
}
export function insertGeneration(gen: Omit<Generation, 'created_at' | 'updated_at'>): Generation {
  const t = now();
  db.prepare(`INSERT INTO generations (id, project_id, concept_id, kind, scene, parent, provider, model, prompt, status, progress, file, error, meta, created_at, updated_at)
    VALUES (@id, @project_id, @concept_id, @kind, @scene, @parent, @provider, @model, @prompt, @status, @progress, @file, @error, @meta, @t, @t)`)
    .run({ ...gen, meta: JSON.stringify(gen.meta), t });
  return { ...gen, created_at: t, updated_at: t };
}
export function updateGeneration(id: string, patch: Partial<Generation>) {
  const fields = Object.keys(patch).filter((k) => k !== 'id');
  if (!fields.length) return;
  const vals: Record<string, unknown> = { id, t: now() };
  for (const f of fields) vals[f] = f === 'meta' ? JSON.stringify(patch.meta) : (patch as Record<string, unknown>)[f];
  db.prepare(`UPDATE generations SET ${fields.map((f) => `${f} = @${f}`).join(', ')}, updated_at = @t WHERE id = @id`).run(vals);
}
export function deleteGeneration(id: string) {
  const gen = getGeneration(id);
  if (!gen) return;
  const kids = db.prepare('SELECT id, file FROM generations WHERE parent = ?').all(id) as { id: string; file: string | null }[];
  for (const k of [...kids, gen]) {
    if (k.file) fs.rmSync(path.join(filesDir(), gen.project_id, k.file), { force: true });
    db.prepare('DELETE FROM generations WHERE id = ?').run(k.id);
  }
}

export function projectDir(id: string) {
  const d = path.join(filesDir(), id);
  fs.mkdirSync(d, { recursive: true });
  return d;
}
