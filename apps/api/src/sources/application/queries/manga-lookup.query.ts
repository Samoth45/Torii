// Manga read through the MangaSource port, shaped for the API responses (T-306, T-310, T-312):
// works with their MangaDex rating (E-49) and the signed relay URLs of their cover (D-45). Knows
// no source: any adapter of the port fits (NFR-RES-03). A cover URL is signed only for a work
// that passed the content filter (SRC-05, D-45): our domain serves no other cover.
import { coverRelayPath, normalizeTag, ok, signCoverPath } from '@torii/shared';
import type { Result } from '@torii/shared';

import type {
  MangaContentFilter,
  MangaPerson,
  MangaRecord,
  MangaSearchQuery,
  MangaSource,
  MangaSourceError,
  MangaTag,
} from '../ports/manga-source.js';

/** Relay paths of a cover: 256 px for cards and lists, 512 px for the details page (D-45). */
export interface CoverUrls {
  readonly small: string;
  readonly large: string;
}

export interface MangaView extends MangaRecord {
  /** `statistics.rating.bayesian`, 2 decimals; null when MangaDex has none. */
  readonly rating: number | null;
  readonly cover: CoverUrls | null;
  /** Attribution kept with every response used for display (LEG-04). */
  readonly attribution: 'mangadex';
}

export interface MangaViewPage {
  readonly total: number;
  readonly items: readonly MangaView[];
}

/**
 * Works read for an author page: they are sorted and paged by the API (total order, CAT-05), so
 * they are all read, up to this many (5 source pages of 100).
 */
export const AUTHOR_MAX_WORKS = 500;
const AUTHOR_PAGE = 100;

const isAccepted = (record: MangaRecord, filter: MangaContentFilter): boolean =>
  record.contentRating === 'safe' ||
  record.contentRating === 'suggestive' ||
  (record.contentRating === 'erotica' && filter.allowErotica);

export class MangaLookup {
  constructor(
    private readonly source: MangaSource,
    /** `IMAGE_PROXY_SECRET`, shared with the relay route of apps/web. */
    private readonly imageProxySecret: string,
  ) {}

  async details(
    id: string,
    filter: MangaContentFilter,
  ): Promise<Result<MangaView | null, MangaSourceError>> {
    const found = await this.source.findById(id, filter);
    if ('error' in found) return found;
    if (found.value === null || !isAccepted(found.value, filter)) return ok(null);
    const [view] = await this.views([found.value], filter);
    return ok(view ?? null);
  }

  async search(
    query: MangaSearchQuery,
    filter: MangaContentFilter,
  ): Promise<Result<MangaViewPage, MangaSourceError>> {
    const page = await this.source.search(query, filter);
    if ('error' in page) return page;
    return ok({ total: page.value.total, items: await this.views(page.value.items, filter) });
  }

  /** Every tag of the source with its group, for the tag menus (`GET /tags`, T-313). */
  tags(): Promise<Result<readonly MangaTag[], MangaSourceError>> {
    return this.source.tags();
  }

  /**
   * Source tag ids by English name in the form of `normalizeTag`: how the `genres` and `exclude`
   * filters reach the manga (4.3). Group keys of the dataset tags follow the MangaDex names (T-313).
   */
  async tagIdsByName(): Promise<Result<ReadonlyMap<string, string>, MangaSourceError>> {
    const tags = await this.source.tags();
    if ('error' in tags) return tags;
    return ok(new Map(tags.value.map((tag) => [normalizeTag(tag.name), tag.id])));
  }

  /** An author or artist of the source; null when unknown. */
  author(id: string): Promise<Result<MangaPerson | null, MangaSourceError>> {
    return this.source.findAuthor(id);
  }

  /** Every work of an author or artist (CAT-05), up to `AUTHOR_MAX_WORKS`, in the source order. */
  async authorWorks(
    personId: string,
    filter: MangaContentFilter,
  ): Promise<Result<readonly MangaView[], MangaSourceError>> {
    const records: MangaRecord[] = [];
    for (let offset = 0; offset < AUTHOR_MAX_WORKS; offset += AUTHOR_PAGE) {
      const page = await this.source.search(
        { authorOrArtist: personId, order: 'year', limit: AUTHOR_PAGE, offset },
        filter,
      );
      if ('error' in page) return page;
      records.push(...page.value.items);
      if (offset + AUTHOR_PAGE >= page.value.total) break;
    }
    const seen = new Set<string>();
    const unique = records.filter((record) => !seen.has(record.id) && seen.add(record.id));
    return ok(await this.views(unique, filter));
  }

  /** Rating and cover of each accepted work; a work the filter refuses is dropped, unsigned. */
  private async views(
    records: readonly MangaRecord[],
    filter: MangaContentFilter,
  ): Promise<MangaView[]> {
    const accepted = records.filter((record) => isAccepted(record, filter));
    if (accepted.length === 0) return [];
    // A missing rating does not break the page (rules/sources): shown as absent.
    const ratings = await this.source.ratings(accepted.map((record) => record.id));
    const ratingOf = (id: string): number | null =>
      'error' in ratings ? null : (ratings.value.get(id) ?? null);
    return Promise.all(
      accepted.map(async (record) => ({
        ...record,
        rating: ratingOf(record.id),
        cover: await this.coverOf(record),
        attribution: 'mangadex' as const,
      })),
    );
  }

  private async coverOf(record: MangaRecord): Promise<CoverUrls | null> {
    if (record.coverFile === null) return null;
    const signature = await signCoverPath(this.imageProxySecret, record.id, record.coverFile);
    return {
      small: coverRelayPath(signature, record.id, record.coverFile, 256),
      large: coverRelayPath(signature, record.id, record.coverFile, 512),
    };
  }
}

export const MANGA_LOOKUP = Symbol('MANGA_LOOKUP');
