import { describe, expect, it } from 'vitest';

import { QUERY_SPACING_MS, RETRY_DELAY_MS, WikidataSparqlSource } from './wikidata-source.js';

// Synthetic SPARQL results (identifiers 90000x): never copied from the real endpoint.
const entity = (qid: string) => ({ value: `http://www.wikidata.org/entity/${qid}` });
const results = {
  head: { vars: ['key', 'item', 'tv', 'movie', 'season', 'parentTv'] },
  results: {
    bindings: [
      { key: { value: '900001' }, item: entity('Q900001'), tv: { value: '1001' } },
      { key: { value: '900002' }, item: entity('Q900002'), movie: { value: '2002' } },
      {
        key: { value: '900003' },
        item: entity('Q900003'),
        season: { value: '3003' },
        parentTv: { value: '3000' },
      },
      { key: { value: '900004' }, item: entity('Q900004'), tv: { value: 'not-a-number' } },
    ],
  },
};

const fakeFetch = (statuses: number[]) => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetch = (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: input instanceof Request ? input.url : input.toString(), init });
    const status = statuses.shift() ?? 200;
    return Promise.resolve(
      new Response(status === 200 ? JSON.stringify(results) : 'busy', { status }),
    );
  };
  return { fetch, calls };
};

describe('Wikidata SPARQL source', () => {
  it('[D-41] one query per key with a User-Agent, statements read from the bindings', async () => {
    const { fetch, calls } = fakeFetch([]);
    const waits: number[] = [];
    const source = new WikidataSparqlSource({
      fetch,
      userAgent: 'Torii-test/0.1 (tests)',
      wait: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    });
    const mal = await source.statements('mal');
    expect(mal).toEqual({
      ok: true,
      value: [
        { key: 'mal', value: '900001', item: 'Q900001', tv: 1001 },
        { key: 'mal', value: '900002', item: 'Q900002', movie: 2002 },
        { key: 'mal', value: '900003', item: 'Q900003', seasonId: 3003, parentTv: 3000 },
      ],
    });
    await source.statements('anidb');
    expect(waits).toEqual([QUERY_SPACING_MS]);
    expect(calls).toHaveLength(2);
    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get('user-agent')).toBe('Torii-test/0.1 (tests)');
    const body = new URLSearchParams(calls[1]?.init?.body as string);
    expect(body.get('query')).toContain('wdt:P5646');
    expect(body.get('query')).toContain('wdt:P12558');
  });

  it('[D-41] a refused query is tried again later, then the source is not read in full', async () => {
    const waits: number[] = [];
    const wait = (ms: number) => {
      waits.push(ms);
      return Promise.resolve();
    };
    const retried = new WikidataSparqlSource({ ...fakeFetch([429]), userAgent: 'x', wait });
    expect((await retried.statements('mal')).ok).toBe(true);
    expect(waits).toEqual([RETRY_DELAY_MS]);

    const failing = new WikidataSparqlSource({
      ...fakeFetch([503, 503, 503]),
      userAgent: 'x',
      wait,
    });
    expect(await failing.statements('mal')).toEqual({
      ok: false,
      error: 'TMDB_SOURCE_UNAVAILABLE',
    });
    const broken = new WikidataSparqlSource({ ...fakeFetch([400]), userAgent: 'x', wait });
    expect(await broken.statements('mal')).toEqual({ ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' });
  });
});
