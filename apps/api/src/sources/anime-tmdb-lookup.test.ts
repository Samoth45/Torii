// Anime → TMDB match and TMDB blocks (T-308, D-41, V-03) on the recorded TMDB fixtures, with an
// in-memory match table and cache.
import { describe, expect, it } from 'vitest';

import { MemorySourceCache, tmdbTestRig } from './sources.testing.js';
import { disabledTmdbSource } from './infrastructure/tmdb/disabled-tmdb.source.js';
import { fixtureHttpGet } from './infrastructure/http/fixture-http-get.js';
import type { HttpGet } from './infrastructure/http/http-get.js';
import type {
  AnimeTmdbLinks,
  TmdbLink,
  TmdbMatchReport,
} from './application/ports/anime-tmdb-links.js';
import type { TmdbKind, TmdbSource } from './application/ports/tmdb-source.js';
import type { MatchedWork } from './application/tmdb-match.js';
import { AnimeTmdbLookup } from './application/queries/anime-tmdb.query.js';
import type { AnimeTmdbView } from './application/queries/anime-tmdb.query.js';

const WORK = '0190a8b2-7c3e-7f00-8000-000000000001';
const NOW = new Date('2026-12-18T12:00:00Z');
const SIX_MONTHS_AGO = new Date('2026-06-10T12:00:00Z');

class MemoryLinks implements AnimeTmdbLinks {
  readonly rows = new Map<string, TmdbLink>();
  readonly writes: string[] = [];

  findLink(workId: string): Promise<TmdbLink | null> {
    return Promise.resolve(this.rows.get(workId) ?? null);
  }

  saveSearchMatch(workId: string, kind: TmdbKind, tmdbId: number, at: Date): Promise<void> {
    this.writes.push(`search ${kind}:${tmdbId}`);
    if (!this.rows.has(workId)) {
      this.rows.set(workId, {
        kind,
        tmdbId,
        season: null,
        seasonId: null,
        episodeOffset: null,
        origin: 'search',
        fetchedAt: at,
      });
    }
    return Promise.resolve();
  }

  setSeason(workId: string, season: number | null, at: Date | null): Promise<void> {
    this.writes.push(`season ${season}`);
    const row = this.rows.get(workId);
    if (row !== undefined) this.rows.set(workId, { ...row, season, fetchedAt: at });
    return Promise.resolve();
  }

  confirmFetched(workId: string, at: Date): Promise<void> {
    this.writes.push('confirm');
    const row = this.rows.get(workId);
    if (row !== undefined) this.rows.set(workId, { ...row, fetchedAt: at });
    return Promise.resolve();
  }

  deleteSearchMatch(workId: string): Promise<void> {
    this.writes.push('delete');
    if (this.rows.get(workId)?.origin === 'search') this.rows.delete(workId);
    return Promise.resolve();
  }
}

class MemoryReport implements TmdbMatchReport {
  readonly lines: string[] = [];

  deadLink(workId: string, link: TmdbLink): void {
    this.lines.push(`dead ${link.origin} ${link.kind}:${link.tmdbId}`);
  }

  movieAtSeasonZero(workId: string, link: TmdbLink, movieId: number | null): void {
    this.lines.push(`season 0 ${link.kind}:${link.tmdbId} → ${movieId ?? 'none'}`);
  }
}

const link = (overrides: Partial<TmdbLink>): TmdbLink => ({
  kind: 'tv',
  tmdbId: 1429,
  season: null,
  seasonId: null,
  episodeOffset: null,
  origin: 'wikidata',
  fetchedAt: null,
  ...overrides,
});

const work = (overrides: Partial<MatchedWork> = {}): MatchedWork => ({
  title: 'Shingeki no Kyojin',
  synonyms: [],
  year: 2013,
  type: 'TV',
  episodes: 25,
  ...overrides,
});

const rig = (row: TmdbLink | null, http: HttpGet = fixtureHttpGet('tmdb')) => {
  const tmdb = tmdbTestRig(http);
  const links = new MemoryLinks();
  if (row !== null) links.rows.set(WORK, row);
  const report = new MemoryReport();
  const cache = new MemorySourceCache();
  const lookup = new AnimeTmdbLookup({
    source: tmdb.source,
    links,
    report,
    cache,
    now: () => NOW,
  });
  const resolve = (matched: MatchedWork = work(), country: string | null = 'FR') =>
    lookup.resolve(WORK, matched, country);
  return { resolve, links, report, cache, urls: tmdb.urls, pause: tmdb.pause };
};

const names = (view: AnimeTmdbView): string[] =>
  view.availability?.providers.map((provider) => provider.name) ?? [];

describe('anime → TMDB match and TMDB blocks', () => {
  it('[DISPO-01] platforms are listed for the selected country', async () => {
    const view = await rig(link({})).resolve();
    expect(view.availabilityStatus).toBe('listed');
    expect(view.availability).toMatchObject({
      country: 'FR',
      seriesFallback: false,
      link: 'https://www.themoviedb.org/tv/1429-jin-ji-no-ju-ren/watch?locale=FR',
    });
    expect(names(view)).toEqual(expect.arrayContaining(['Netflix', 'Crunchyroll']));
    expect(view.complete).toBe(true);
  });

  it('[DISPO-01] unmapped anime reports unknown availability', async () => {
    const { resolve, urls, links } = rig(null);
    const unmatched = work({ title: 'Match Shoujo PV', type: 'SPECIAL', year: 2016, episodes: 1 });
    const view = await resolve(unmatched);
    expect(view).toMatchObject({
      availability: null,
      availabilityStatus: 'unknown',
      synopsis: null,
      bannerUrl: null,
      complete: true,
    });
    expect(urls.map((url) => new URL(url).pathname)).toEqual(['/3/search/tv', '/3/search/movie']);
    expect(links.rows.size).toBe(0);
    // The failure is kept 7 days: no new search.
    await resolve(unmatched);
    expect(urls).toHaveLength(2);
  });

  it('[UI-09] banner url is returned when TMDB has one', async () => {
    const view = await rig(link({})).resolve();
    expect(view.bannerUrl).toBe('https://image.tmdb.org/t/p/w1280/rqbCbjB19amtOtFQbb3K2lgm2zv.jpg');
  });

  it('[LANG-03] French synopsis comes from TMDB', async () => {
    const view = await rig(link({})).resolve();
    expect(view.synopsis?.scope).toBe('title');
    expect(view.synopsis?.fr).toMatch(/^Dans un monde ravagé par des titans/);
  });

  it('[DISPO-01] season providers are used when the season has some', async () => {
    const { resolve, links } = rig(link({ seasonId: 98013 }));
    const view = await resolve(work({ title: 'Shingeki no Kyojin Season 3 Part 2', year: 2019 }));
    expect(view.availability?.seriesFallback).toBe(false);
    expect(names(view)).toContain('Netflix');
    // The series has Disney Plus in France, its season 3 has not.
    expect(names(view)).not.toContain('Disney Plus');
    // tmdb_season_id 98013 converted into season 3 on first use (V-09: the number comes from TMDB).
    expect(links.rows.get(WORK)).toMatchObject({ season: 3, fetchedAt: NOW });
  });

  it('[DISPO-01] series providers are labelled when the season has none', async () => {
    const view = await rig(link({ tmdbId: 45790, season: 6, origin: 'mapping' })).resolve(
      work({ title: 'JoJo no Kimyou na Bouken: Steel Ball Run', year: 2026 }),
    );
    expect(view.availability?.seriesFallback).toBe(true);
    expect(names(view)).toContain('Netflix');
  });

  it('[DISPO-01] a country without offers gets an empty list, not unknown', async () => {
    const view = await rig(link({ tmdbId: 24835, season: 2, origin: 'mapping' })).resolve(
      work({ title: 'Clannad: After Story', year: 2008 }),
    );
    expect(view.availabilityStatus).toBe('listed');
    expect(view.availability).toMatchObject({ providers: [], seriesFallback: true });
  });

  it('[DISPO-01] movie attached to season 0 is searched as a movie', async () => {
    const row = link({ tmdbId: 1429, season: 0, origin: 'mapping' });
    const { resolve, urls, links, report } = rig(row);
    const kOn = work({
      title: 'K-On! Movie',
      synonyms: ['K-ON! The Movie'],
      type: 'MOVIE',
      year: 2011,
      episodes: 1,
    });
    const view = await resolve(kOn, 'US');
    expect(view.availability?.seriesFallback).toBe(false);
    expect(names(view)).toContain('HiDive');
    expect(view.synopsis).toEqual({
      scope: 'title',
      fr: expect.stringMatching(/^Les filles du club de musique légère/) as string,
    });
    expect(view.bannerUrl).toBe('https://image.tmdb.org/t/p/w1280/ydhtzzLouUZsMSnCiswAkaPQrB6.jpg');
    // The mapping row has priority over a search row: it is never changed, the film is cached.
    expect(links.rows.get(WORK)).toEqual(row);
    expect(links.writes).toEqual([]);
    expect(report.lines).toEqual(['season 0 tv:1429 → 120811']);
    const searches = () => urls.filter((url) => url.includes('/search/')).length;
    expect(searches()).toBe(1);
    await resolve(kOn, 'US');
    expect(searches()).toBe(1);
    expect(report.lines).toHaveLength(1);
  });

  it('[DISPO-01] a film at season 0 without a movie record keeps the series, labelled', async () => {
    const { resolve, urls } = rig(link({ tmdbId: 1429, season: 0, origin: 'mapping' }));
    const pv = work({ title: 'Match Shoujo PV', type: 'MOVIE', year: 2016, episodes: 1 });
    const view = await resolve(pv);
    expect(view.availability?.seriesFallback).toBe(true);
    expect(names(view)).toContain('Netflix');
    const searches = () => urls.filter((url) => url.includes('/search/')).length;
    expect(searches()).toBe(1);
    // The miss is kept 24 hours.
    await resolve(pv);
    expect(searches()).toBe(1);
  });

  it('[DISPO-01] search rejects a movie candidate for a TV work', async () => {
    const { resolve, urls, links } = rig(null);
    const view = await resolve(
      work({ title: 'K-On! Movie', synonyms: ['K-ON! The Movie'], type: 'TV', year: 2011 }),
    );
    expect(view.availabilityStatus).toBe('unknown');
    expect(urls.map((url) => new URL(url).pathname)).toEqual(['/3/search/tv']);
    expect(links.rows.size).toBe(0);
  });

  it('[DISPO-01] a search match is kept as a search row and used', async () => {
    const { resolve, links } = rig(null);
    const view = await resolve(work({ title: 'Usagi Drop', year: 2011, episodes: 11 }));
    expect(links.rows.get(WORK)).toMatchObject({
      kind: 'tv',
      tmdbId: 45213,
      origin: 'search',
      fetchedAt: NOW,
    });
    expect(names(view)).toContain('Crunchyroll');
    expect(view.synopsis?.fr).toMatch(/^Daikichi, 30 ans/);
  });

  it('[LANG-03] sequel shows the season synopsis, never the series one', async () => {
    const view = await rig(link({ season: 3, episodeOffset: 12, origin: 'mapping' })).resolve(
      work({ title: 'Shingeki no Kyojin Season 3 Part 2', year: 2019 }),
    );
    expect(view.synopsis).toEqual({
      scope: 'season',
      fr: expect.stringMatching(/^Au cours de la dernière bataille/) as string,
      en: expect.stringMatching(/^The truth about the Titans/) as string,
    });
    // A season TMDB does not know gives no synopsis at all, never the series one.
    const unknownSeason = await rig(link({ season: 9, origin: 'mapping' })).resolve();
    expect(unknownSeason.synopsis).toEqual({ scope: 'season' });
  });

  it('[DISPO-01] a search row whose TMDB record is gone is deleted, then not searched again', async () => {
    const { resolve, links, report, urls } = rig(
      link({ tmdbId: 999999999, origin: 'search', fetchedAt: SIX_MONTHS_AGO }),
    );
    const view = await resolve(work({ title: 'Usagi Drop', year: 2011 }));
    expect(view.availabilityStatus).toBe('unknown');
    expect(links.rows.has(WORK)).toBe(false);
    expect(report.lines).toEqual(['dead search tv:999999999']);
    // Negative cache, 24 h: no TMDB call, no search, although a search would now succeed.
    const calls = urls.length;
    expect((await resolve(work({ title: 'Usagi Drop', year: 2011 }))).availabilityStatus).toBe(
      'unknown',
    );
    expect(urls).toHaveLength(calls);
  });

  it('[DISPO-01] a wikidata row whose TMDB record is gone is kept, its season reset', async () => {
    const { resolve, links, report } = rig(
      link({ tmdbId: 999999999, seasonId: 3624, season: 2, fetchedAt: SIX_MONTHS_AGO }),
    );
    const view = await resolve();
    expect(view.availabilityStatus).toBe('unknown');
    expect(links.rows.get(WORK)).toMatchObject({
      origin: 'wikidata',
      tmdbId: 999999999,
      season: null,
      fetchedAt: null,
    });
    expect(links.writes).not.toContain('delete');
    expect(report.lines).toEqual(['dead wikidata tv:999999999']);
  });

  it('[D-41] a row older than 5 months is confirmed when its TMDB record exists', async () => {
    const { resolve, links } = rig(link({ origin: 'search', fetchedAt: SIX_MONTHS_AGO }));
    await resolve();
    expect(links.rows.get(WORK)?.fetchedAt).toEqual(NOW);
    const recent = rig(link({ origin: 'search', fetchedAt: new Date('2026-10-01T00:00:00Z') }));
    await recent.resolve();
    expect(recent.links.writes).toEqual([]);
  });

  it('[DISPO-01] without a country the block asks for one, synopsis and banner still given', async () => {
    const { resolve, urls } = rig(link({}));
    const view = await resolve(work(), null);
    expect(view.availability).toBeNull();
    expect(view.availabilityStatus).toBe('country_required');
    expect(view.bannerUrl).not.toBeNull();
    expect(urls.some((url) => url.includes('watch/providers'))).toBe(false);
    // An anime without a match is unknown whatever the country: no selector to show.
    expect(
      (await rig(null).resolve(work({ title: 'Match Shoujo PV' }), null)).availabilityStatus,
    ).toBe('unknown');
  });

  it('[SRC-04] TMDB down: the blocks are left out and the answer is incomplete', async () => {
    const { resolve, pause } = rig(link({}));
    await pause.pause('tmdb', 10);
    expect(await resolve()).toEqual({
      synopsis: null,
      bannerUrl: null,
      availability: null,
      availabilityStatus: 'source_unavailable',
      complete: false,
    });
  });

  it('[SRC-04] disabled TMDB calls nothing and reports unknown availability', async () => {
    const links = new MemoryLinks();
    const lookup = new AnimeTmdbLookup({
      source: disabledTmdbSource() satisfies TmdbSource,
      links,
      report: new MemoryReport(),
      cache: new MemorySourceCache(),
      now: () => NOW,
    });
    expect(await lookup.resolve(WORK, work(), 'FR')).toEqual({
      synopsis: null,
      bannerUrl: null,
      availability: null,
      availabilityStatus: 'unknown',
      complete: true,
    });
    expect(links.writes).toEqual([]);
  });
});
