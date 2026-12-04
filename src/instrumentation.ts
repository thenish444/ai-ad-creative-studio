export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.HOSTED !== '1') return;
  // Hosted clean-up: delete projects older than RETENTION_DAYS, every hour.
  const { cleanup } = await import('./lib/cleanup');
  const g = globalThis as unknown as { __studioCleanup?: NodeJS.Timeout };
  if (g.__studioCleanup) return;
  setTimeout(() => cleanup(), 60_000);
  g.__studioCleanup = setInterval(() => cleanup(), 60 * 60_000);
}
