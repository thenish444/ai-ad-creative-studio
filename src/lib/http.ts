/** Fetch with timeout and readable errors that never include API keys. */
export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

export async function call(url: string, init: RequestInit & { label: string; timeoutMs?: number }): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(init.timeoutMs ?? 120_000) });
  } catch (e) {
    const msg = (e as Error).name === 'TimeoutError' ? 'timed out' : (e as Error).message;
    throw new ApiError(`${init.label}: ${msg}`);
  }
  if (!res.ok) {
    const text = await res.text();
    let detail = text.slice(0, 400);
    try {
      const j = JSON.parse(text);
      detail = j.error?.message || j.error?.code || j.detail?.[0]?.msg || (typeof j.detail === 'string' ? j.detail : '') || j.message || detail;
    } catch { /* not JSON */ }
    const hint = res.status === 401 || res.status === 403 ? ' Check the API key and that this model is enabled on your account.' : res.status === 429 ? ' Rate limit or quota reached; wait or add credit.' : '';
    throw new ApiError(`${init.label}: HTTP ${res.status}. ${detail}${hint}`, res.status);
  }
  return res;
}

export async function callJson<T = Record<string, unknown>>(url: string, init: RequestInit & { label: string; timeoutMs?: number }): Promise<T> {
  const res = await call(url, init);
  return (await res.json()) as T;
}

export async function download(url: string, label: string, headers?: Record<string, string>): Promise<Buffer> {
  const res = await call(url, { label: `${label} download`, headers, timeoutMs: 300_000 });
  return Buffer.from(await res.arrayBuffer());
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Poll until done() returns a value, with backoff. */
export async function poll<T>(fn: () => Promise<T | null>, opts: { label: string; maxMinutes?: number; onTick?: (n: number) => void }): Promise<T> {
  const until = Date.now() + (opts.maxMinutes ?? 20) * 60_000;
  let n = 0;
  while (Date.now() < until) {
    await sleep(n < 6 ? 5000 : 10_000);
    opts.onTick?.(++n);
    const v = await fn();
    if (v !== null) return v;
  }
  throw new ApiError(`${opts.label}: still not finished after ${opts.maxMinutes ?? 20} minutes.`);
}

export function dataUrl(buf: Buffer, mime: string) {
  return `data:${mime};base64,${buf.toString('base64')}`;
}
