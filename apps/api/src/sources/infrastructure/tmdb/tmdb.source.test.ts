import { ok } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { TMDB_MIN_PAUSE_SECONDS } from '../../../common/rate-limit/source-pause.js';
import { jsonReply, tmdbTestRig } from '../../sources.testing.js';
import { fixtureHttpGet } from '../http/fixture-http-get.js';
import type { HttpGet, HttpReply } from '../http/http-get.js';
import { disabledTmdbSource } from './disabled-tmdb.source.js';

/** Recorded (V-03 works): Attack on Titan, Clannad, K-On! The Movie, Usagi Drop. */
const ATTACK_ON_TITAN = 1429;
const CLANNAD = 24835;
const K_ON_MOVIE = 120811;
const ATTACK_ON_TITAN_SEASON_3 = { id: 98013, number: 3 };

const fixtures = (): HttpGet => fixtureHttpGet('tmdb');

const answering =
  (reply: HttpReply): HttpGet =>
  () =>
    Promise.resolve(reply);

const valueOf = <T>(result: { ok: true; value: T } | { ok: false }): T => {
  if (!result.ok) throw new Error('expected a value');
  return result.value;
};

describe('TMDB adapter', () => {
  it('[DISPO-01] platforms are listed for the selected country', async () => {
    const { source } = tmdbTestRig(fixtures());
    const france = valueOf(
      await source.providers({ kind: 'tv', id: ATTACK_ON_TITAN, season: null }, 'FR'),
    );
    expect(france?.link).toBe(
      'https://www.themoviedb.org/tv/1429-jin-ji-no-ju-ren/watch?locale=FR',
    );
    expect(france?.providers[0]).toEqual({
      id: 8,
      name: 'Netflix',
      logoUrl: expect.stringMatching(/^https:\/\/image\.tmdb\.org\/t\/p\/w92\/.+\.png$/) as string,
      offers: ['flatrate'],
    });
    const adn = france?.providers.find((provider) => provider.name === 'Animation Digital Network');
    expect(adn?.offers).toEqual(['flatrate', 'ads']);
    expect(france?.providers.map((provider) => provider.name)).not.toContain('Hulu');

    const unitedStates = valueOf(
      await source.providers({ kind: 'tv', id: ATTACK_ON_TITAN, season: null }, 'US'),
    );
    expect(unitedStates?.providers.map((provider) => provider.name)).toContain('Hulu');
  });

  it('[DISPO-01] a country without offers gets an empty list', async () => {
    const { source } = tmdbTestRig(fixtures());
    expect(
      valueOf(await source.providers({ kind: 'tv', id: CLANNAD, season: null }, 'FR')),
    ).toEqual({ link: null, providers: [] });
  });

  it('[DISPO-01] season and movie platforms are read from their own endpoints', async () => {
    const { source, urls } = tmdbTestRig(fixtures());
    const season = valueOf(
      await source.providers({ kind: 'tv', id: ATTACK_ON_TITAN, season: 3 }, 'FR'),
    );
    expect(season?.providers.map((provider) => provider.name)).not.toContain('Disney Plus');
    const movie = valueOf(
      await source.providers({ kind: 'movie', id: K_ON_MOVIE, season: null }, 'US'),
    );
    expect(movie?.providers.map((provider) => provider.name)).toContain('HiDive');
    expect(urls).toEqual([
      'https://api.themoviedb.org/3/tv/1429/season/3/watch/providers',
      'https://api.themoviedb.org/3/movie/120811/watch/providers',
    ]);
  });

  it('[ADR-015] platforms are cached per country, the token stays in a header', async () => {
    const headers: Readonly<Record<string, string>>[] = [];
    const http: HttpGet = (url, sent) => {
      headers.push(sent);
      return fixtures()(url, sent);
    };
    const { source, urls, tokens } = tmdbTestRig(http);
    const target = { kind: 'tv', id: ATTACK_ON_TITAN, season: null } as const;
    await source.providers(target, 'FR');
    await source.providers(target, 'FR');
    expect(urls).toHaveLength(1);
    await source.providers(target, 'US');
    expect(urls).toHaveLength(2);
    expect(tokens.requested).toEqual(['tmdb', 'tmdb']);
    expect(urls.every((url) => !url.includes('test-token'))).toBe(true);
    expect(headers[0]).toEqual({ Accept: 'application/json', Authorization: 'Bearer test-token' });
  });

  it('[LANG-03] French overview, banner path and seasons of a series', async () => {
    const { source } = tmdbTestRig(fixtures());
    const title = valueOf(await source.title('tv', ATTACK_ON_TITAN));
    expect(title?.overviewFr).toMatch(/^Dans un monde ravagé par des titans/);
    expect(title?.backdropPath).toBe('/rqbCbjB19amtOtFQbb3K2lgm2zv.jpg');
    expect(title?.seasons).toContainEqual(ATTACK_ON_TITAN_SEASON_3);
    const movie = valueOf(await source.title('movie', K_ON_MOVIE));
    expect(movie?.overviewFr).toMatch(/^Les filles du club de musique légère/);
    expect(movie?.seasons).toEqual([]);
  });

  it('[LANG-03] season overviews are read in French and English', async () => {
    const { source } = tmdbTestRig(fixtures());
    const season = valueOf(await source.season(ATTACK_ON_TITAN, 3));
    expect(season?.overview.fr).toMatch(/^Au cours de la dernière bataille/);
    expect(season?.overview.en).toMatch(/^The truth about the Titans/);
  });

  it('[D-41] search candidates carry names, year and original language', async () => {
    const { source, urls } = tmdbTestRig(fixtures());
    expect(valueOf(await source.search('tv', 'Usagi Drop', 2011))).toEqual([
      {
        kind: 'tv',
        id: 45213,
        names: ['Usagi Drop', 'うさぎドロップ'],
        year: 2011,
        originalLanguage: 'ja',
      },
    ]);
    expect(valueOf(await source.search('movie', 'K-On! Movie', 2011))).toEqual([
      {
        kind: 'movie',
        id: K_ON_MOVIE,
        names: ['K-ON! The Movie', '映画 けいおん！'],
        year: 2011,
        originalLanguage: 'ja',
      },
    ]);
    expect(valueOf(await source.search('tv', 'Match Shoujo PV', 2016))).toEqual([]);
    expect(urls[0]).toBe(
      'https://api.themoviedb.org/3/search/tv?query=Usagi+Drop&first_air_date_year=2011',
    );
  });

  it('[DISPO-01] an unknown TMDB record is absent, not an error', async () => {
    const { source, reporter } = tmdbTestRig(fixtures());
    expect(await source.title('tv', 999999999)).toEqual(ok(null));
    expect(await source.providers({ kind: 'tv', id: 999999999, season: null }, 'FR')).toEqual(
      ok(null),
    );
    expect(reporter.errors).toEqual([]);
  });

  it('[D-41] a 429 pauses TMDB for its Retry-After, 10 s at least', async () => {
    const { source, pause, reporter } = tmdbTestRig(fixtures());
    expect(await source.title('tv', 999999998)).toEqual({
      ok: false,
      error: 'SOURCE_UNAVAILABLE',
    });
    expect(pause.paused.get('tmdb')).toBe(TMDB_MIN_PAUSE_SECONDS);
    expect(reporter.pauses).toEqual([{ source: 'tmdb', httpStatus: 429, seconds: 10 }]);

    const later = tmdbTestRig(answering({ ...jsonReply(429, {}), retryAfter: '30' }));
    await later.source.title('tv', ATTACK_ON_TITAN);
    expect(later.pause.paused.get('tmdb')).toBe(30);
  });

  it('[D-41] a paused TMDB is not called, and serves its stale cache', async () => {
    const { source, urls, pause, cache } = tmdbTestRig(fixtures());
    await source.title('tv', ATTACK_ON_TITAN);
    cache.age();
    await pause.pause('tmdb', 10);
    const stale = valueOf(await source.title('tv', ATTACK_ON_TITAN));
    expect(stale?.backdropPath).toBe('/rqbCbjB19amtOtFQbb3K2lgm2zv.jpg');
    expect(await source.title('tv', CLANNAD)).toEqual({ ok: false, error: 'SOURCE_UNAVAILABLE' });
    expect(urls).toHaveLength(1);
  });

  it('[D-41] a failing TMDB is reported and answers unavailable', async () => {
    const { source, reporter } = tmdbTestRig(answering(jsonReply(500, {})));
    expect(await source.title('tv', ATTACK_ON_TITAN)).toEqual({
      ok: false,
      error: 'SOURCE_UNAVAILABLE',
    });
    expect(reporter.errors).toMatchObject([
      { source: 'tmdb', route: 'tmdb /tv/{id}', httpStatus: 500 },
    ]);
  });

  it('[SRC-04] disabled TMDB calls nothing and answers absent', async () => {
    const source = disabledTmdbSource();
    expect(source.enabled).toBe(false);
    expect(await source.title('tv', ATTACK_ON_TITAN)).toEqual(ok(null));
    expect(await source.search('tv', 'Usagi Drop', 2011)).toEqual(ok([]));
  });
});
