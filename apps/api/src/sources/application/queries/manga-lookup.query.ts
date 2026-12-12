// Manga read through the MangaSource port, shaped for the API responses (T-306, T-310, T-312):
// works with their MangaDex rating (E-49) and the signed relay URLs of their cover (D-45). Knows
// no source: any adapter of the port fits (NFR-RES-03). A cover URL is signed only for a work
// that passed the content filter (SRC-05, D-45): our domain serves no other cover.
import { coverRelayPath, ok, signCoverPath } from '@torii/shared';
import type { Result } from '@torii/shared';

import type {
  MangaContentFilter,
  MangaRecord,
  MangaSearchQuery,
  MangaSource,
  MangaSourceError,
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
