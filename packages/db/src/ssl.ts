// TLS (specs 2.10, D-42): `ssl: 'require'` everywhere except a database on this machine
// (Docker, Testcontainers), which has no certificate.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal']);

export type SslMode = 'require' | false;

export const sslFor = (url: string): SslMode =>
  LOCAL_HOSTS.has(new URL(url).hostname) ? false : 'require';

/**
 * URL for drizzle-kit: given a `url`, drizzle-kit 0.31 ignores `dbCredentials.ssl` and connects in
 * clear text, which Supabase refuses (ESSLREQUIRED). postgres.js reads `sslmode` from the URL.
 */
export const withSslMode = (url: string): string => {
  if (sslFor(url) === false) return url;
  const parsed = new URL(url);
  parsed.searchParams.set('sslmode', 'require');
  return parsed.toString();
};
