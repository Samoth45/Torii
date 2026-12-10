// Adapter of the DatasetSource port: the `latest` release of cedya77/anime-offline-database
// (specs 6.5 step 2, V-01 § 1.2). The tag `latest` exists and its assets are replaced every week.
// Each file is checked against the SHA-256 `digest` of its asset (GitHub API `releases/tags/latest`).
import { createHash } from 'node:crypto';

import type {
  DatasetFile,
  DatasetSource,
  DeadEntriesProvider,
  SourceResult,
} from '../application/ports.js';

export const DATASET_REPOSITORY = 'cedya77/anime-offline-database';
export const DATASET_FILE = 'anime-offline-database.jsonl';

interface ReleaseAsset {
  readonly name: string;
  readonly browser_download_url: string;
  readonly digest?: string | null;
}

export interface GithubReleaseSourceOptions {
  readonly fetch: typeof fetch;
  /** Explicit client name, required by the GitHub API. */
  readonly userAgent: string;
  /** `GITHUB_TOKEN` of the workflow, optional (one API call per run). */
  readonly token?: string;
  readonly repository?: string;
}

const sha256Of = (digest: string | null | undefined): string | null =>
  digest?.startsWith('sha256:') === true ? digest.slice('sha256:'.length).toLowerCase() : null;

export class GithubReleaseSource implements DatasetSource {
  private assets?: Promise<SourceResult<ReadonlyMap<string, ReleaseAsset>>>;

  constructor(private readonly options: GithubReleaseSourceOptions) {}

  async openEntries(): Promise<SourceResult<DatasetFile>> {
    const found = await this.asset(DATASET_FILE);
    if (!found.ok) return found;
    const expected = sha256Of(found.value.digest);
    const response = await this.download(found.value.browser_download_url);
    if (!response.ok) return response;
    // The DOM and undici typings of `Response.body` disagree: the bytes are Uint8Array chunks.
    const body = response.value.body as ReadableStream<Uint8Array> | null;
    if (body === null) return { ok: false, error: 'DATASET_SOURCE_UNAVAILABLE' };

    const hash = createHash('sha256');
    let actual: string | null = null;
    return {
      ok: true,
      value: {
        lines: async function* () {
          const decoder = new TextDecoder('utf-8', { fatal: true });
          let pending = '';
          const reader = body.getReader();
          let finished = false;
          try {
            for (let read = await reader.read(); !read.done; read = await reader.read()) {
              const chunk = read.value;
              hash.update(chunk);
              pending += decoder.decode(chunk, { stream: true });
              const parts = pending.split('\n');
              pending = parts.pop() ?? '';
              yield* parts;
            }
            finished = true;
          } finally {
            // A reader that stops early (release already imported) cancels the download: an open
            // response keeps its socket, and the process would never exit (staging, 10/12/2026).
            if (!finished) await reader.cancel().catch(() => undefined);
          }
          pending += decoder.decode();
          actual = hash.digest('hex');
          if (pending !== '') yield pending;
        },
        digestMatches: () => expected !== null && actual === expected,
      },
    };
  }

  async deadEntries(provider: DeadEntriesProvider): Promise<SourceResult<readonly string[]>> {
    const found = await this.asset(`${provider}-minified.json`);
    if (!found.ok) return found;
    const response = await this.download(found.value.browser_download_url);
    if (!response.ok) return response;
    const bytes = Buffer.from(await response.value.arrayBuffer());
    const expected = sha256Of(found.value.digest);
    if (expected === null || createHash('sha256').update(bytes).digest('hex') !== expected)
      return { ok: false, error: 'DATASET_DIGEST_MISMATCH' };
    const json: unknown = JSON.parse(bytes.toString('utf8'));
    const dead =
      typeof json === 'object' && json !== null && 'deadEntries' in json
        ? json.deadEntries
        : undefined;
    if (!Array.isArray(dead) || !dead.every((id) => typeof id === 'string'))
      throw new Error(`${provider}-minified.json has no deadEntries list`);
    return { ok: true, value: dead };
  }

  private asset(name: string): Promise<SourceResult<ReleaseAsset>> {
    this.assets ??= this.listAssets();
    return this.assets.then((assets) => {
      if (!assets.ok) return assets;
      const asset = assets.value.get(name);
      return asset === undefined
        ? { ok: false, error: 'DATASET_ASSET_MISSING' }
        : { ok: true, value: asset };
    });
  }

  private async listAssets(): Promise<SourceResult<ReadonlyMap<string, ReleaseAsset>>> {
    const repository = this.options.repository ?? DATASET_REPOSITORY;
    const response = await this.options.fetch(
      `https://api.github.com/repos/${repository}/releases/tags/latest`,
      {
        headers: {
          accept: 'application/vnd.github+json',
          'user-agent': this.options.userAgent,
          'x-github-api-version': '2022-11-28',
          ...(this.options.token === undefined
            ? {}
            : { authorization: `Bearer ${this.options.token}` }),
        },
      },
    );
    if (response.status === 404) return { ok: false, error: 'DATASET_ASSET_MISSING' };
    if (!response.ok) return { ok: false, error: 'DATASET_SOURCE_UNAVAILABLE' };
    const release = (await response.json()) as { assets?: readonly ReleaseAsset[] };
    return { ok: true, value: new Map((release.assets ?? []).map((asset) => [asset.name, asset])) };
  }

  private async download(url: string): Promise<SourceResult<Response>> {
    const response = await this.options.fetch(url, {
      headers: { 'user-agent': this.options.userAgent },
      redirect: 'follow',
    });
    return response.ok
      ? { ok: true, value: response }
      : { ok: false, error: 'DATASET_SOURCE_UNAVAILABLE' };
  }
}
