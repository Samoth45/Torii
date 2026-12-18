// What TMDB adds to an anime (T-308, D-41, ADR-017 amended, V-03, V-09): the TMDB record of the
// work from `anime_tmdb_links`, searched on demand when the table has none, then its synopsis, its
// banner and its platforms for one country. Never blocking: what fails is left out (SRC-04).
import { ok } from '@torii/shared';
import type { Availability, AvailabilityStatus, Result } from '@torii/shared';

import { CACHE_DURATIONS } from '../../../common/cache/source-cache.js';
import type { CacheDurations, CacheKey, SourceCache } from '../../../common/cache/source-cache.js';
import type { AnimeTmdbLinks, TmdbLink, TmdbMatchReport } from '../ports/anime-tmdb-links.js';
import { TMDB_BANNER_BASE } from '../ports/tmdb-source.js';
import type {
  TmdbError,
  TmdbKind,
  TmdbProviders,
  TmdbSource,
  TmdbTitle,
} from '../ports/tmdb-source.js';
import { acceptsCandidate, isOneOff, searchKinds } from '../tmdb-match.js';
import type { MatchedWork } from '../tmdb-match.js';

/**
 * Synopsis from TMDB, in the languages it has. `title`: the work is a whole series (season 1
 * without offset) or a movie, French only (English comes from Jikan). `season`: a later season or
 * a part of one; only the season's own overview, never the series' one (LANG-03 CA1).
 */
export type TmdbSynopsis =
  | { readonly scope: 'title'; readonly fr?: string }
  | { readonly scope: 'season'; readonly fr?: string; readonly en?: string };

export interface AnimeTmdbView {
  readonly synopsis: TmdbSynopsis | null;
  readonly bannerUrl: string | null;
  readonly availability: Availability | null;
  readonly availabilityStatus: AvailabilityStatus;
  /** False when TMDB failed: the CDN must not keep the answer (NFR-RES-01). */
  readonly complete: boolean;
}

export interface AnimeTmdbLookupDependencies {
  readonly source: TmdbSource;
  readonly links: AnimeTmdbLinks;
  readonly report: TmdbMatchReport;
  readonly cache: SourceCache;
  /** The clock (specs 6.2): dates of `tmdb_fetched_at`. */
  readonly now: () => Date;
}

/** Revalidation of what came from the TMDB API (2.4, V-09 § 2.1): beyond 5 months. */
const REVALIDATE_AFTER_MONTHS = 5;

const UNKNOWN: AnimeTmdbView = {
  synopsis: null,
  bannerUrl: null,
  availability: null,
  availabilityStatus: 'unknown',
  complete: true,
};

const UNAVAILABLE: AnimeTmdbView = {
  ...UNKNOWN,
  availabilityStatus: 'source_unavailable',
  complete: false,
};

/** The TMDB record whose blocks are shown, once the match is read. */
interface Target {
  readonly kind: TmdbKind;
  readonly id: number;
  readonly title: TmdbTitle;
  /** Season whose platforms come first; null for a movie or a whole series. */
  readonly season: number | null;
  /** The work is one season of the series: its synopsis is the season's, never the series'. */
  readonly ofSeason: boolean;
  /** The series' platforms are not the work's own: shown with "disponibilités de la série". */
  readonly seriesOnly: boolean;
}

const movieTarget = (id: number, title: TmdbTitle): Target => ({
  kind: 'movie',
  id,
  title,
  season: null,
  ofSeason: false,
  seriesOnly: false,
});

export class AnimeTmdbLookup {
  private readonly now: () => Date;

  constructor(private readonly deps: AnimeTmdbLookupDependencies) {
    this.now = deps.now;
  }

  async resolve(workId: string, work: MatchedWork, country: string | null): Promise<AnimeTmdbView> {
    if (!this.deps.source.enabled) return UNKNOWN;
    const [dead] = await this.deps.cache.readMany<boolean>([this.key('dead-link', workId)]);
    if (dead?.state === 'fresh') return UNKNOWN;

    const link = await this.linkOf(workId, work);
    if ('error' in link) return UNAVAILABLE;
    if (link.value === null) return UNKNOWN;

    const title = await this.deps.source.title(link.value.kind, link.value.tmdbId);
    if ('error' in title) return UNAVAILABLE;
    if (title.value === null) {
      await this.dead(workId, link.value);
      return UNKNOWN;
    }
    const row = await this.refresh(workId, link.value, title.value);

    let complete = true;
    const target = await this.targetOf(workId, work, row, title.value);
    if ('error' in target) complete = false;
    const chosen = 'error' in target ? this.seriesTarget(row, title.value) : target.value;

    const synopsis = await this.synopsisOf(chosen);
    if ('error' in synopsis) complete = false;
    const backdrop = chosen.title.backdropPath;
    const base = {
      synopsis: 'error' in synopsis ? null : synopsis.value,
      bannerUrl: backdrop === null ? null : `${TMDB_BANNER_BASE}${backdrop}`,
    };
    if (country === null) {
      return { ...base, availability: null, availabilityStatus: 'country_required', complete };
    }
    const availability = await this.availabilityOf(chosen, country);
    if ('error' in availability) {
      return {
        ...base,
        availability: null,
        availabilityStatus: 'source_unavailable',
        complete: false,
      };
    }
    if (availability.value === null) {
      return { ...base, availability: null, availabilityStatus: 'unknown', complete };
    }
    return { ...base, availability: availability.value, availabilityStatus: 'listed', complete };
  }

  /** The row of the work, or a match found now by the search (D-41), kept as a `search` row. */
  private async linkOf(
    workId: string,
    work: MatchedWork,
  ): Promise<Result<TmdbLink | null, TmdbError>> {
    const row = await this.deps.links.findLink(workId);
    if (row !== null) return ok(row);
    const failureKey = this.key('match-failure', workId);
    const [failure] = await this.deps.cache.readMany<boolean>([failureKey]);
    if (failure?.state === 'fresh') return ok(null);

    const found = await this.search(work, searchKinds(work));
    if ('error' in found) return found;
    if (found.value === null) {
      await this.deps.cache.write(failureKey, true);
      return ok(null);
    }
    const at = this.now();
    await this.deps.links.saveSearchMatch(workId, found.value.kind, found.value.id, at);
    return ok({
      kind: found.value.kind,
      tmdbId: found.value.id,
      season: null,
      seasonId: null,
      episodeOffset: null,
      origin: 'search',
      fetchedAt: at,
    });
  }

  /**
   * Title + year search (V-03 § 7.3): the first accepted candidate of the first endpoint that
   * gives one. The other endpoint is asked only when the first gives no accepted record.
   */
  private async search(
    work: MatchedWork,
    kinds: readonly TmdbKind[],
  ): Promise<Result<{ kind: TmdbKind; id: number } | null, TmdbError>> {
    if (work.year === null) return ok(null);
    for (const kind of kinds) {
      const candidates = await this.deps.source.search(kind, work.title, work.year);
      if ('error' in candidates) return candidates;
      const accepted = candidates.value.find((candidate) => acceptsCandidate(work, candidate));
      if (accepted !== undefined) return ok({ kind, id: accepted.id });
    }
    return ok(null);
  }

  /**
   * The TMDB record is gone (404): a `search` row is deleted (a later search may find a new
   * record), another row is kept, the source decides, and its season conversion is reset. No new
   * call for 24 h. Logged for a manual correction.
   */
  private async dead(workId: string, link: TmdbLink): Promise<void> {
    this.deps.report.deadLink(workId, link);
    if (link.origin === 'search') {
      await this.deps.links.deleteSearchMatch(workId);
    } else if (link.seasonId !== null && (link.season !== null || link.fetchedAt !== null)) {
      await this.deps.links.setSeason(workId, null, null);
    }
    await this.deps.cache.write(this.key('dead-link', workId), true);
  }

  /**
   * Revalidation beyond 5 months (`tmdb_fetched_at`, 2.4) and conversion of `tmdb_season_id` into
   * a season number on first use, both from `/tv/{id}` (V-09 § 2.1).
   */
  private async refresh(workId: string, link: TmdbLink, title: TmdbTitle): Promise<TmdbLink> {
    const at = this.now();
    let row = link;
    if (row.kind === 'tv' && row.season === null && row.seasonId !== null) {
      const season = title.seasons.find((candidate) => candidate.id === row.seasonId);
      if (season !== undefined) {
        await this.deps.links.setSeason(workId, season.number, at);
        return { ...row, season: season.number, fetchedAt: at };
      }
    }
    const limit = new Date(at);
    limit.setUTCMonth(limit.getUTCMonth() - REVALIDATE_AFTER_MONTHS);
    if (row.fetchedAt !== null && row.fetchedAt < limit) {
      await this.deps.links.confirmFetched(workId, at);
      row = { ...row, fetchedAt: at };
    }
    return row;
  }

  /** What the match points to; a film attached to season 0 is searched as a movie (V-03 § 6.2). */
  private async targetOf(
    workId: string,
    work: MatchedWork,
    link: TmdbLink,
    title: TmdbTitle,
  ): Promise<Result<Target, TmdbError>> {
    if (link.kind === 'movie') {
      return ok(movieTarget(link.tmdbId, title));
    }
    if (link.season === 0 && isOneOff(work)) {
      const movieId = await this.movieAtSeasonZero(workId, work, link);
      if ('error' in movieId) return movieId;
      if (movieId.value !== null) {
        const movie = await this.deps.source.title('movie', movieId.value);
        if ('error' in movie) return movie;
        if (movie.value !== null) {
          return ok(movieTarget(movieId.value, movie.value));
        }
      }
      return ok(this.seriesTarget(link, title));
    }
    return ok(this.seriesTarget(link, title));
  }

  /**
   * A series: whole (`season` null, or season 1 without offset), or one season. A season whose
   * number is unknown (conversion failed) gets the series' platforms, labelled.
   */
  private seriesTarget(link: TmdbLink, title: TmdbTitle): Target {
    const attached = link.season !== null || link.seasonId !== null;
    const wholeSeries =
      link.season === null ? !attached : link.season === 1 && !((link.episodeOffset ?? 0) > 0);
    return {
      kind: link.kind,
      id: link.tmdbId,
      title,
      season: link.kind === 'tv' ? link.season : null,
      ofSeason: link.kind === 'tv' && !wholeSeries,
      seriesOnly: link.kind === 'tv' && attached && link.season === null,
    };
  }

  /**
   * The film of a work attached to season 0: searched as a movie with the acceptance rule, kept
   * 90 days in the cache (24 h when none is found), never written over the row, which has
   * priority (D-41). Logged for a manual correction.
   */
  private async movieAtSeasonZero(
    workId: string,
    work: MatchedWork,
    link: TmdbLink,
  ): Promise<Result<number | null, TmdbError>> {
    const key = this.key('movie-match', workId, CACHE_DURATIONS.tmdbMovieMatch);
    const [cached] = await this.deps.cache.readMany<{ movieId: number | null }>([key]);
    if (cached?.state === 'fresh') return ok(cached.data.movieId);
    const found = await this.search(work, ['movie']);
    if ('error' in found) return found;
    const movieId = found.value?.id ?? null;
    await this.deps.cache.write(
      movieId === null ? { ...key, durations: CACHE_DURATIONS.tmdbMovieMiss } : key,
      { movieId },
    );
    this.deps.report.movieAtSeasonZero(workId, link, movieId);
    return ok(movieId);
  }

  /** LANG-03 CA1: a season's own overview for a later season, the record's French one otherwise. */
  private async synopsisOf(target: Target): Promise<Result<TmdbSynopsis | null, TmdbError>> {
    if (!target.ofSeason) {
      const fr = target.title.overviewFr;
      return ok(fr === null ? null : { scope: 'title', fr });
    }
    if (target.season === null) return ok({ scope: 'season' });
    const season = await this.deps.source.season(target.id, target.season);
    if ('error' in season) return season;
    return ok({ scope: 'season', ...season.value?.overview });
  }

  /**
   * DISPO-01: the season's platforms when the list is not empty, otherwise the series' ones with
   * "disponibilités de la série" (CA4); a movie's own platforms. Null when TMDB has no record.
   */
  private async availabilityOf(
    target: Target,
    country: string,
  ): Promise<Result<Availability | null, TmdbError>> {
    const listed = (providers: TmdbProviders, seriesFallback: boolean): Availability => ({
      country,
      providers: [...providers.providers],
      seriesFallback,
      link: providers.link,
    });
    if (target.kind === 'tv' && target.season !== null) {
      const season = await this.deps.source.providers(
        { kind: 'tv', id: target.id, season: target.season },
        country,
      );
      if ('error' in season) return season;
      if (season.value !== null && season.value.providers.length > 0) {
        return ok(listed(season.value, false));
      }
    }
    const record = await this.deps.source.providers(
      { kind: target.kind, id: target.id, season: null },
      country,
    );
    if ('error' in record) return record;
    if (record.value === null) return ok(null);
    const fallback = target.seriesOnly || (target.kind === 'tv' && target.season !== null);
    return ok(listed(record.value, fallback));
  }

  private key(
    resource: string,
    workId: string,
    durations: CacheDurations = resource === 'dead-link'
      ? CACHE_DURATIONS.tmdbDeadLink
      : CACHE_DURATIONS.tmdbMatchFailure,
  ): CacheKey {
    return { source: 'tmdb', resource, id: workId, durations };
  }
}

export const ANIME_TMDB_LOOKUP = Symbol('ANIME_TMDB_LOOKUP');
