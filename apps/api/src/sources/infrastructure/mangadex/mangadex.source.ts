// MangaDex adapter of the MangaSource port (specs 4.4, 4.5, 6.3, V-07, D-40).
// Every call: pause key checked, shared outbound token taken (SRC-06), only `User-Agent` and
// `Accept` sent. Every read goes through the source cache (SRC-02, ADR-015). Content filtering:
// `contentRating[]` always explicit on lists, and every response re-checked, `GET /manga/{id}`
// included, which does not filter (SRC-05).
import { createHash } from 'node:crypto';

import { err, ok } from '@torii/shared';
import type { Result } from '@torii/shared';

import { CACHE_DURATIONS, readThrough } from '../../../common/cache/source-cache.js';
import type { CacheKey, SourceCache } from '../../../common/cache/source-cache.js';
import type { ErrorReporter } from '../../../common/observability/error-reporter.js';
import type { OutboundTokens } from '../../../common/rate-limit/outbound-tokens.js';
import { MANGADEX_PAUSE_SECONDS } from '../../../common/rate-limit/source-pause.js';
import type { SourcePause } from '../../../common/rate-limit/source-pause.js';
import type {
  MangaContentFilter,
  MangaPage,
  MangaPerson,
  MangaRecord,
  MangaOrder,
  MangaSearchQuery,
  MangaSource,
  MangaSourceError,
  MangaTag,
} from '../../application/ports/manga-source.js';
import type { HttpGet, HttpReply } from '../http/http-get.js';
import {
  authorEntitySchema,
  mangaEntitySchema,
  mangaListSchema,
  parseManga,
  roundRating,
  statisticsSchema,
  tagListSchema,
  tagSchema,
  toMangaTag,
} from './mangadex-parse.js';
import type { MangaDexContentRating } from './mangadex-parse.js';

export const MANGADEX_API = 'https://api.mangadex.org';

/** Largest page and grouped read of the API (V-07 § 3.4, § 4). */
export const MANGADEX_MAX_LIMIT = 100;
/** `offset + limit ≤ 10 000`, otherwise 400 (V-07 § 3.4). */
export const MANGADEX_MAX_WINDOW = 10_000;

const DETAIL_INCLUDES = ['cover_art', 'author', 'artist'] as const;
/** Titles read A to Z, every other order from the highest value (4.3). */
const ORDER_DIRECTION: Readonly<Record<MangaOrder, 'asc' | 'desc'>> = {
  relevance: 'desc',
  rating: 'desc',
  followedCount: 'desc',
  year: 'desc',
  title: 'asc',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Ids in a path become `{id}` in reports: the journal keeps endpoint templates only. */
const UUID_IN_PATH = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Ratings asked for: never `pornographic`, `erotica` only with PREF-02 (ADR-018, D-40). */
export const contentRatingsFor = (filter: MangaContentFilter): readonly string[] =>
  filter.allowErotica ? ['safe', 'suggestive', 'erotica'] : ['safe', 'suggestive'];

/** The adapter-side check of every work read (SRC-05 CA3). */
export const isAccepted = (rating: MangaDexContentRating, filter: MangaContentFilter): boolean =>
  rating === 'safe' || rating === 'suggestive' || (rating === 'erotica' && filter.allowErotica);

const acceptedOnly = (records: readonly MangaRecord[], filter: MangaContentFilter): MangaRecord[] =>
  records.filter((record) => isAccepted(record.contentRating, filter));

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    result.push(items.slice(start, start + size));
  }
  return result;
};

/** Short digest of a query or of a group of ids: cache keys stay short, and hold no title. */
const digest = (text: string): string =>
  createHash('sha256').update(text).digest('base64url').slice(0, 22);

type Param = readonly [string, string];

type Reply = { readonly found: true; readonly json: unknown } | { readonly found: false };

export interface MangaDexSourceDependencies {
  readonly http: HttpGet;
  readonly tokens: OutboundTokens;
  readonly pause: SourcePause;
  readonly cache: SourceCache;
  readonly reporter: Pick<ErrorReporter, 'sourceError' | 'sourcePaused'>;
  /** `MANGADEX_USER_AGENT` (mandatory, V-02). */
  readonly userAgent: string;
  readonly baseUrl?: string;
}

export class MangaDexMangaSource implements MangaSource {
  private readonly baseUrl: string;

  constructor(private readonly deps: MangaDexSourceDependencies) {
    this.baseUrl = deps.baseUrl ?? MANGADEX_API;
  }

  async search(
    query: MangaSearchQuery,
    filter: MangaContentFilter,
  ): Promise<Result<MangaPage, MangaSourceError>> {
    const offset = Math.max(0, Math.trunc(query.offset));
    const limit = Math.min(
      MANGADEX_MAX_LIMIT,
      Math.max(0, Math.trunc(query.limit)),
      MANGADEX_MAX_WINDOW - offset,
    );
    const empty: MangaPage = { total: 0, items: [] };
    if (limit <= 0) return ok(empty);
    if (query.authorOrArtist !== undefined && !UUID.test(query.authorOrArtist)) return ok(empty);
    const params: Param[] = [];
    if (query.title !== undefined) params.push(['title', query.title]);
    if (query.authorOrArtist !== undefined) params.push(['authorOrArtist', query.authorOrArtist]);
    if (query.year !== undefined) params.push(['year', String(query.year)]);
    for (const status of query.statuses ?? []) params.push(['status[]', status]);
    if (query.demographic !== undefined)
      params.push(['publicationDemographic[]', query.demographic]);
    const included = query.includedTags ?? [];
    const excluded = query.excludedTags ?? [];
    // Modes set explicitly: every included tag required, any excluded tag refused (4.3).
    for (const tag of included) params.push(['includedTags[]', tag]);
    if (included.length > 0) params.push(['includedTagsMode', 'AND']);
    for (const tag of excluded) params.push(['excludedTags[]', tag]);
    if (excluded.length > 0) params.push(['excludedTagsMode', 'OR']);
    params.push([`order[${query.order}]`, ORDER_DIRECTION[query.order]], ['limit', String(limit)]);
    if (offset > 0) params.push(['offset', String(offset)]);
    // The works of a person carry their authors and artists: the roles on the author page.
    const includes = query.authorOrArtist === undefined ? ['cover_art'] : DETAIL_INCLUDES;
    params.push(...this.listParams(filter, includes));
    const key = this.key('search', digest(JSON.stringify(params)));
    const page = await readThrough(this.deps.cache, key, async () => {
      const reply = await this.call('/manga', params);
      if ('error' in reply) return reply;
      return ok(reply.value.found ? this.readList(reply.value.json) : { total: 0, items: [] });
    });
    if ('error' in page) return page;
    return ok({ total: page.value.total, items: acceptedOnly(page.value.items, filter) });
  }

  async findById(
    id: string,
    filter: MangaContentFilter,
  ): Promise<Result<MangaRecord | null, MangaSourceError>> {
    if (!UUID.test(id)) return ok(null);
    const found = await readThrough(this.deps.cache, this.mangaKey(id), async () => {
      const reply = await this.call(
        `/manga/${id}`,
        DETAIL_INCLUDES.map((include) => ['includes[]', include] as const),
      );
      if ('error' in reply) return reply;
      if (!reply.value.found) return ok(null);
      const entity = mangaEntitySchema.safeParse(reply.value.json);
      // Pornographic: cached as absent, never as a work (D-40).
      return ok((entity.success ? parseManga(entity.data.data)?.record : undefined) ?? null);
    });
    if ('error' in found) return found;
    const record = found.value;
    return ok(record !== null && isAccepted(record.contentRating, filter) ? record : null);
  }

  async findByIds(
    ids: readonly string[],
    filter: MangaContentFilter,
  ): Promise<Result<readonly MangaRecord[], MangaSourceError>> {
    const wanted = [...new Set(ids.filter((id) => UUID.test(id)))];
    if (wanted.length === 0) return ok([]);
    // One MGET for every id (D-44); the misses are fetched in groups of 100 (V-07 § 4).
    const cached = await this.deps.cache.readMany<MangaRecord | null>(
      wanted.map((id) => this.mangaKey(id)),
    );
    const byId = new Map<string, MangaRecord | null>();
    const stale = new Map<string, MangaRecord | null>();
    const missing: string[] = [];
    wanted.forEach((id, index) => {
      const entry = cached[index];
      if (entry?.state === 'fresh') byId.set(id, entry.data);
      else {
        if (entry?.state === 'stale') stale.set(id, entry.data);
        missing.push(id);
      }
    });
    for (const group of chunks(missing, MANGADEX_MAX_LIMIT)) {
      const params: Param[] = [
        ...group.map((id) => ['ids[]', id] as const),
        ['limit', String(group.length)],
        ...this.listParams(filter, DETAIL_INCLUDES),
      ];
      const reply = await this.call('/manga', params);
      if ('error' in reply) {
        // Source down: stale entries are served, an id with no entry at all fails the read.
        if (group.some((id) => !stale.has(id))) return reply;
        for (const id of group) byId.set(id, stale.get(id) ?? null);
        continue;
      }
      // Same includes as the detail: the records share its cache key. A work missing from the
      // reply is not cached as absent: it may be an erotica work left out by this filter only.
      const items = reply.value.found ? this.readList(reply.value.json).items : [];
      for (const record of items) {
        byId.set(record.id, record);
        await this.deps.cache.write(this.mangaKey(record.id), record);
      }
    }
    const records = wanted.flatMap((id) => {
      const record = byId.get(id);
      return record === undefined || record === null ? [] : [record];
    });
    return ok(acceptedOnly(records, filter));
  }

  async findAuthor(id: string): Promise<Result<MangaPerson | null, MangaSourceError>> {
    if (!UUID.test(id)) return ok(null);
    return readThrough(this.deps.cache, this.key('author', id), async () => {
      const reply = await this.call(`/author/${id}`, []);
      if ('error' in reply) return reply;
      if (!reply.value.found) return ok(null);
      const author = authorEntitySchema.safeParse(reply.value.json);
      return ok(
        author.success ? { id: author.data.data.id, name: author.data.data.attributes.name } : null,
      );
    });
  }

  async ratings(
    ids: readonly string[],
  ): Promise<Result<ReadonlyMap<string, number>, MangaSourceError>> {
    const wanted = [...new Set(ids.filter((id) => UUID.test(id)))];
    const ratings = new Map<string, number>();
    for (const group of chunks(wanted, MANGADEX_MAX_LIMIT)) {
      const key = this.key('ratings', digest([...group].sort().join(',')));
      const read = await readThrough(this.deps.cache, key, async () => {
        const reply = await this.call(
          '/statistics/manga',
          group.map((id) => ['manga[]', id] as const),
        );
        if ('error' in reply) return reply;
        const parsed = reply.value.found ? statisticsSchema.safeParse(reply.value.json) : undefined;
        const entries: [string, number][] = [];
        for (const [id, stats] of Object.entries(parsed?.success ? parsed.data.statistics : {})) {
          const bayesian = stats.rating?.bayesian;
          if (typeof bayesian === 'number') entries.push([id, roundRating(bayesian)]);
        }
        return ok(entries);
      });
      if ('error' in read) return read;
      for (const [id, rating] of read.value) ratings.set(id, rating);
    }
    return ok(ratings);
  }

  async tags(): Promise<Result<readonly MangaTag[], MangaSourceError>> {
    return readThrough(
      this.deps.cache,
      { source: 'mangadex', resource: 'tags', id: 'all', durations: CACHE_DURATIONS.mangadexTags },
      async () => {
        const reply = await this.call('/manga/tag', []);
        if ('error' in reply) return reply;
        const list = reply.value.found ? tagListSchema.safeParse(reply.value.json) : undefined;
        const tags = (list?.success ? list.data.data : []).flatMap((item) => {
          const tag = tagSchema.safeParse(item);
          return tag.success ? [toMangaTag(tag.data)] : [];
        });
        return ok(tags);
      },
    );
  }

  // --- Source calls ---

  private key(resource: string, id: string): CacheKey {
    return { source: 'mangadex', resource, id, durations: CACHE_DURATIONS.mangadex };
  }

  private mangaKey(id: string): CacheKey {
    return this.key('manga', id);
  }

  private listParams(filter: MangaContentFilter, includes: readonly string[]): Param[] {
    return [
      ...contentRatingsFor(filter).map((rating) => ['contentRating[]', rating] as const),
      ...includes.map((include) => ['includes[]', include] as const),
    ];
  }

  /** Works of a list, pornographic ones dropped (they are never cached). */
  private readList(json: unknown): MangaPage {
    const list = mangaListSchema.safeParse(json);
    if (!list.success) return { total: 0, items: [] };
    const items = list.data.data.flatMap((item) => {
      const record = parseManga(item)?.record;
      return record === undefined ? [] : [record];
    });
    return { total: list.data.total, items };
  }

  /**
   * One GET to MangaDex: paused source or no token → SOURCE_UNAVAILABLE without calling; 404 →
   * absent; 429 or 403 → the source is paused 60 s (specs 4.4); any other failure, a 400 with a
   * plain text body included (V-07 § 3.4), is reported and answers SOURCE_UNAVAILABLE.
   */
  private async call(
    path: string,
    params: readonly Param[],
  ): Promise<Result<Reply, MangaSourceError>> {
    const endpoint = `mangadex ${path.replace(UUID_IN_PATH, '/{id}')}`;
    if (await this.deps.pause.isPaused('mangadex')) return err('SOURCE_UNAVAILABLE');
    if (!(await this.deps.tokens.acquire('mangadex'))) return err('SOURCE_UNAVAILABLE');
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [name, value] of params) url.searchParams.append(name, value);
    let reply: HttpReply;
    try {
      reply = await this.deps.http(url.toString(), {
        'User-Agent': this.deps.userAgent,
        Accept: 'application/json',
      });
    } catch (error) {
      await this.report(endpoint, 503, error);
      return err('SOURCE_UNAVAILABLE');
    }
    if (reply.status === 429 || reply.status === 403) {
      await this.deps.pause.pause('mangadex', MANGADEX_PAUSE_SECONDS);
      this.deps.reporter.sourcePaused('mangadex', reply.status, MANGADEX_PAUSE_SECONDS);
      return err('SOURCE_UNAVAILABLE');
    }
    if (reply.status === 404) return ok({ found: false });
    if (reply.status !== 200) {
      // The body is not read: a 400 may be plain text (`limit` > 100), and it is never logged.
      await this.report(
        endpoint,
        reply.status,
        new Error(`HTTP ${reply.status} (${reply.contentType ?? 'no content type'})`),
      );
      return err('SOURCE_UNAVAILABLE');
    }
    try {
      return ok({ found: true, json: JSON.parse(reply.body) as unknown });
    } catch (error) {
      await this.report(endpoint, reply.status, error);
      return err('SOURCE_UNAVAILABLE');
    }
  }

  private report(endpoint: string, httpStatus: number, error: unknown): Promise<void> {
    return this.deps.reporter.sourceError({
      source: 'mangadex',
      code: 'SOURCE_UNAVAILABLE',
      route: endpoint,
      httpStatus,
      error,
    });
  }
}
