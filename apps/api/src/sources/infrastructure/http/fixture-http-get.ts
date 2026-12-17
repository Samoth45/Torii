// Fixtures transport (SOURCES_MODE=fixtures, NFR-MAINT-02): answers the responses recorded in
// `apps/api/test/fixtures/<source>/` by `pnpm --filter @torii/api record-fixtures` (or by V-07).
// Each file starts with `_fixture: { request, status }`; a request is matched on its path and its
// query parameters, whatever their order. A request with no fixture gets a 404: absent, as an
// unknown work would be. Never calls the network.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { HttpGet, HttpReply } from './http-get.js';

/** `apps/api/test/fixtures/`, from `src/sources/infrastructure/http/` as from `dist/…`. */
export const FIXTURES_DIR = fileURLToPath(new URL('../../../../test/fixtures/', import.meta.url));

/**
 * Host, path and sorted query parameters: the key of a recorded response. A leading `GET `, as
 * the V-08 recordings write their request, is dropped.
 */
export const canonicalRequest = (url: string): string => {
  const parsed = new URL(url.replace(/^GET\s+/, ''));
  const params = [...parsed.searchParams.entries()]
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .sort();
  return `${parsed.host}${parsed.pathname}?${params.join('&')}`;
};

interface FixtureHeader {
  readonly request: string;
  readonly status: number;
}

const headerOf = (content: unknown): FixtureHeader | undefined => {
  if (typeof content !== 'object' || content === null || !('_fixture' in content)) return undefined;
  const header = content._fixture as Partial<FixtureHeader> | null;
  if (typeof header?.request !== 'string' || typeof header.status !== 'number') return undefined;
  return { request: header.request, status: header.status };
};

/** Loads every `*.json` of `<dir>/<source>/` once. */
export const fixtureHttpGet = (source: string, dir: string = FIXTURES_DIR): HttpGet => {
  const folder = join(dir, source);
  const replies = new Map<string, HttpReply>();
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
    const body = readFileSync(join(folder, file), 'utf8');
    const header = headerOf(JSON.parse(body));
    if (header === undefined) continue;
    replies.set(canonicalRequest(header.request), {
      status: header.status,
      contentType: 'application/json',
      body,
    });
  }
  const notFound: HttpReply = {
    status: 404,
    contentType: 'application/json',
    body: JSON.stringify({ result: 'error', errors: [{ status: 404, title: 'Not found' }] }),
  };
  return (url) => Promise.resolve(replies.get(canonicalRequest(url)) ?? notFound);
};
