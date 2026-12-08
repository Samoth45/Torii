// Shared helpers for the V-04 throwaway scripts. Not production code.
// URLs are read from the environment only (node --env-file=../../../../.env).
import postgres from 'postgres';

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// Hides password and project ref so a URL can be printed or quoted in the note.
export function maskUrl(url) {
  const u = new URL(url);
  const user = u.username.replace(/\.[a-z0-9]{20}$/, '.<project-ref>');
  const host = u.hostname.replace(/^db\.[a-z0-9]{20}\./, 'db.<project-ref>.');
  return `${u.protocol}//${user}:<password>@${host}:${u.port}${u.pathname}${u.search}`;
}

export function client(url, options = {}) {
  return postgres(url, {
    ssl: 'require',
    connect_timeout: 15,
    query_timeout: 30,
    onnotice: () => {},
    ...options,
  });
}

export function stats(values) {
  const s = [...values].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)];
  return {
    n: s.length,
    min: round(s[0]),
    median: round(q(0.5)),
    p95: round(q(0.95)),
    max: round(s[s.length - 1]),
  };
}

export const round = (x) => Math.round(x * 10) / 10;
export const ms = (start) => Number(process.hrtime.bigint() - start) / 1e6;
export const now = () => process.hrtime.bigint();

// Error messages can contain the host name, hence the project ref: hide it.
const hideRef = (text) => text?.replace(/[a-z0-9]{20}(?=\.supabase\.co|\b)/g, '<project-ref>');

export function errorSummary(e) {
  return { name: e?.name, code: e?.code, message: hideRef(e?.message), cause: hideRef(e?.cause?.message) };
}
