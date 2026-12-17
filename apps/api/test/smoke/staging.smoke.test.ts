// Smoke tests of the staging deployment (deploy-staging.yml, T-109), through the fixed domain of
// the front: the request goes through proxy.ts, then the API, as a visitor's would (D-02, D-28).
// Environment: STAGING_ORIGIN (https://torii-app-staging.vercel.app), DIAGNOSTICS_TOKEN (D-47) and,
// when the web project of staging is protected, WEB_PROTECTION_BYPASS (its automation token).
import { describe, expect, it } from 'vitest';

const required = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`Missing environment variable ${name}`);
  return value;
};

const origin = required('STAGING_ORIGIN');
const bypass = process.env['WEB_PROTECTION_BYPASS'];

const call = (path: string, headers: Record<string, string> = {}) =>
  fetch(new URL(path, origin), {
    headers: {
      ...(bypass === undefined || bypass === '' ? {} : { 'x-vercel-protection-bypass': bypass }),
      ...headers,
    },
    cache: 'no-store',
  });

/** Public IPv4 of the runner, as any site sees it (GitHub runners have no IPv6 route, V-04 § 5). */
const runnerIp = async (): Promise<string> => {
  const response = await fetch('https://checkip.amazonaws.com', { cache: 'no-store' });
  expect(response.status).toBe(200);
  return (await response.text()).trim();
};

const seenIp = async (headers: Record<string, string> = {}): Promise<unknown> => {
  const response = await call('/api/diagnostics/client-ip', {
    'x-diagnostics-token': required('DIAGNOSTICS_TOKEN'),
    ...headers,
  });
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return ((await response.json()) as { ip: unknown }).ip;
};

describe('staging smoke tests', () => {
  it('[ADR-025] staging answers /api/health through its fixed domain', async () => {
    const response = await call('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ postgres: 'ok', redis: 'ok' });
  });

  it('[NFR-SEC-03] staging sees the real visitor ip and ignores a forged header', async () => {
    const expected = await runnerIp();

    expect(await seenIp()).toBe(expected);
    expect(
      await seenIp({
        'x-forwarded-for': '198.51.100.1',
        'x-real-ip': '198.51.100.2',
        'x-client-ip': '198.51.100.3',
      }),
    ).toBe(expected);
  });

  it('[NFR-PERF-03] staging search answers under one second on the real catalog', async () => {
    // Varied searches on the real catalog. The unknown `run` parameter is ignored by the API and
    // keeps the CDN from answering from its cache (s-maxage, 4.3).
    const run = `${Date.now()}`;
    const searches = [
      'q=shingeki no kyojin',
      'q=attack on titan',
      `q=${encodeURIComponent("l'attaque des titans")}`,
      'q=cowboy bebob',
      'q=kimets',
      'q=k',
      'q=no',
      'q=season 2',
      'genres=action&genres=comedy&exclude=romance',
      'format=tv&status=finished&sort=title&page=50',
    ];
    const timed = async (query: string, round: number) => {
      const started = performance.now();
      // NFR-PERF-03 is about the local anime catalog: the anime block alone (T-306).
      const response = await call(`/api/catalog/search?type=anime&${query}&run=${run}-${round}`);
      expect(response.status).toBe(200);
      await response.arrayBuffer();
      return performance.now() - started;
    };
    // Warm-up round (cold start of the function), then three timed rounds.
    for (const query of searches) await timed(query, 0);
    const timings: { query: string; ms: number }[] = [];
    for (let round = 1; round <= 3; round += 1)
      for (const query of searches)
        timings.push({ query, ms: Math.round(await timed(query, round)) });
    // The timings of each search (fixed queries, no user data) are in the log and in the failure.
    const report = searches
      .map(
        (query) =>
          `${query}: ${timings
            .filter((t) => t.query === query)
            .map((t) => t.ms)
            .join(' / ')} ms`,
      )
      .join('\n');
    const durations = timings.map((t) => t.ms).sort((a, b) => a - b);
    const p95 = durations[Math.ceil(durations.length * 0.95) - 1]!;
    console.info(`[NFR-PERF-03] staging search p95 ${p95} ms\n${report}`);
    expect(p95, report).toBeLessThan(1_000);
    // 40 requests in a row: the 30 s of the smoke config are not enough (first run, 12/12/2026).
  }, 180_000);
});
