import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { DATASET_FILE, GithubReleaseSource } from './github-release-source.js';

const FIXTURE = readFileSync(
  new URL('../../../test/fixtures/dataset/release-2026-48.jsonl', import.meta.url),
);
const DEAD = Buffer.from(
  JSON.stringify({ $schema: 'x', lastUpdate: '2026-11-29', deadEntries: ['10002', '7'] }),
);
const API = 'https://api.github.com/repos/cedya77/anime-offline-database/releases/tags/latest';
const DOWNLOAD = 'https://github.com/cedya77/anime-offline-database/releases/download/latest/';

const sha256 = (bytes: Buffer): string =>
  `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

/** Serves a release in small chunks, so that lines span several chunks. */
const fakeFetch = (
  files: Record<string, Buffer>,
  options: { digests?: Record<string, string>; status?: number } = {},
) => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = (input: string | URL | Request, init?: RequestInit): Promise<Response> =>
    Promise.resolve(respond(input instanceof Request ? input.url : input.toString(), init));
  const respond = (url: string, init?: RequestInit): Response => {
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url === API) {
      if (options.status !== undefined) return new Response('{}', { status: options.status });
      const assets = Object.entries(files).map(([name, bytes]) => ({
        name,
        browser_download_url: `${DOWNLOAD}${name}`,
        digest: options.digests?.[name] ?? sha256(bytes),
      }));
      return Response.json({ tag_name: 'latest', assets });
    }
    const bytes = files[url.slice(DOWNLOAD.length)];
    if (bytes === undefined) return new Response('', { status: 404 });
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let start = 0; start < bytes.length; start += 97)
          controller.enqueue(new Uint8Array(bytes.subarray(start, start + 97)));
        controller.close();
      },
    });
    return new Response(stream);
  };
  return { fetch, calls };
};

const read = async (lines: AsyncIterable<string>): Promise<string[]> => {
  const out: string[] = [];
  for await (const line of lines) out.push(line);
  return out;
};

describe('GitHub release source', () => {
  it('[SRC-01] the release file is streamed line by line and checked against its SHA-256', async () => {
    const { fetch, calls } = fakeFetch({ [DATASET_FILE]: FIXTURE });
    const source = new GithubReleaseSource({
      fetch,
      userAgent: 'torii-dataset-import',
      token: 't',
    });
    const opened = await source.openEntries();
    if (!opened.ok) throw new Error(opened.error);
    const lines = await read(opened.value.lines());
    expect(lines).toEqual(FIXTURE.toString('utf8').trimEnd().split('\n'));
    expect(opened.value.digestMatches()).toBe(true);
    expect(calls[0]?.headers).toMatchObject({
      'user-agent': 'torii-dataset-import',
      authorization: 'Bearer t',
    });
  });

  it('[SRC-01] a file that does not match the asset digest is rejected', async () => {
    const { fetch } = fakeFetch(
      { [DATASET_FILE]: FIXTURE, 'kitsu-minified.json': DEAD },
      { digests: { [DATASET_FILE]: `sha256:${'0'.repeat(64)}`, 'kitsu-minified.json': 'x' } },
    );
    const source = new GithubReleaseSource({ fetch, userAgent: 'torii-dataset-import' });
    const opened = await source.openEntries();
    if (!opened.ok) throw new Error(opened.error);
    await read(opened.value.lines());
    expect(opened.value.digestMatches()).toBe(false);
    expect(await source.deadEntries('kitsu')).toEqual({
      ok: false,
      error: 'DATASET_DIGEST_MISMATCH',
    });
  });

  it('[SRC-01] dead entries are read from the file of each provider', async () => {
    const { fetch, calls } = fakeFetch({ 'myanimelist-minified.json': DEAD });
    const source = new GithubReleaseSource({ fetch, userAgent: 'torii-dataset-import' });
    expect(await source.deadEntries('myanimelist')).toEqual({ ok: true, value: ['10002', '7'] });
    expect(await source.deadEntries('anidb')).toEqual({
      ok: false,
      error: 'DATASET_ASSET_MISSING',
    });
    expect(calls.filter((call) => call.url === API)).toHaveLength(1);
  });

  it('[SRC-01] a release without the file or an unreachable API fails with a stable code', async () => {
    const empty = new GithubReleaseSource({ fetch: fakeFetch({}).fetch, userAgent: 'u' });
    expect(await empty.openEntries()).toEqual({ ok: false, error: 'DATASET_ASSET_MISSING' });
    const down = new GithubReleaseSource({
      fetch: fakeFetch({}, { status: 503 }).fetch,
      userAgent: 'u',
    });
    expect(await down.openEntries()).toEqual({ ok: false, error: 'DATASET_SOURCE_UNAVAILABLE' });
  });

  it('[D-29] a reader that stops after the metadata line cancels the download', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"$schema":"x"}\n{"title":"a"}\n'));
        // Never closed: like a large download that is still coming.
      },
      cancel() {
        cancelled = true;
      },
    });
    const fetch = (input: string | URL | Request): Promise<Response> =>
      Promise.resolve(
        (input instanceof Request ? input.url : input.toString()) === API
          ? Response.json({
              assets: [{ name: DATASET_FILE, browser_download_url: `${DOWNLOAD}${DATASET_FILE}` }],
            })
          : new Response(body),
      );
    const opened = await new GithubReleaseSource({ fetch, userAgent: 'test' }).openEntries();
    if (!opened.ok) throw new Error(opened.error);
    for await (const line of opened.value.lines()) {
      expect(line).toBe('{"$schema":"x"}');
      break;
    }
    expect(cancelled).toBe(true);
  });
});
