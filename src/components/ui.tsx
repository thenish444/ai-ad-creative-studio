'use client';
import { useState } from 'react';

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.json !== undefined ? { 'Content-Type': 'application/json', ...(init?.headers || {}) } : init?.headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: 'no-store',
  });
  if (res.status === 401) { window.location.assign('/login'); throw new Error('Sign in required'); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error || `HTTP ${res.status}`);
  return j as T;
}

export function Card({ title, children, actions, className = '' }: { title?: string; children: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-lg bg-inset px-3 py-2 font-mono text-[13px]" title={value}>{value}</code>
      <button type="button" className="btn btn-secondary !min-h-[38px] shrink-0" onClick={async () => { await navigator.clipboard.writeText(value).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1500); }}>
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

export function Pill({ tone = 'neutral', children, title }: { tone?: 'good' | 'bad' | 'ok' | 'neutral' | 'signal'; children: React.ReactNode; title?: string }) {
  const cls = { good: 'bg-good/10 text-good', bad: 'bg-bad/10 text-bad', ok: 'bg-ok/10 text-ok', neutral: 'bg-inset text-ink-2', signal: 'bg-signal-soft text-signal' }[tone];
  return <span title={title} className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium ${cls}`}>{children}</span>;
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-1 text-[15px]">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--color-ink)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint && <span className="block text-[13px] text-muted">{hint}</span>}</span>
    </label>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error'; children: React.ReactNode }) {
  const cls = tone === 'error' ? 'bg-bad/10 text-bad' : tone === 'warn' ? 'bg-ok/10 text-ink' : 'bg-signal-soft text-ink';
  return <div role={tone === 'error' ? 'alert' : undefined} className={`rounded-xl px-4 py-3 text-[14px] leading-relaxed ${cls}`}>{children}</div>;
}
