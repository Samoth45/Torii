import { describe, expect, it } from 'vitest';

import type { AnimeListsEntry, MappedWork, WikidataStatement } from './ports.js';
import { buildAnimeListsLinks, buildWikidataLinks } from './tmdb-links.js';

// Synthetic identifiers only (90000x): never values copied from Wikidata or Anime-Lists.
const works = new Map<string, MappedWork>([
  ['mal:900001', { workId: 'w1', type: 'TV', episodes: 12 }],
  ['anidb:900001', { workId: 'w1', type: 'TV', episodes: 12 }],
  ['mal:900002', { workId: 'w2', type: 'MOVIE', episodes: 1 }],
  ['anilist:900002', { workId: 'w2', type: 'MOVIE', episodes: 1 }],
  ['mal:900003', { workId: 'w3', type: 'TV', episodes: 12 }],
  ['mal:900004', { workId: 'w4', type: 'UNKNOWN', episodes: 0 }],
  ['anidb:900005', { workId: 'w5', type: 'SPECIAL', episodes: 1 }],
  ['anidb:900006', { workId: 'w6', type: 'OVA', episodes: 2 }],
]);

const statement = (
  key: WikidataStatement['key'],
  value: string,
  item: string,
  fact: Partial<WikidataStatement>,
): WikidataStatement => ({ key, value, item, ...fact });

const tv = (tmdbId: number, seasonId: number | null = null) => ({
  kind: 'tv',
  tmdbId,
  season: null,
  seasonId,
  offset: null,
});

describe('Wikidata links', () => {
  it('[D-41] series, movie and season items give one wikidata link per work', () => {
    const built = buildWikidataLinks(
      [
        statement('mal', '900001', 'Q900001', { tv: 1001 }),
        // The same work reached again by AniDB through the same item: still one value.
        statement('anidb', '900001', 'Q900001', { tv: 1001 }),
        statement('anilist', '900002', 'Q900002', { movie: 2002 }),
        // A season item without a series of its own: the series comes from its parent (P179).
        statement('mal', '900003', 'Q900003', { seasonId: 3003, parentTv: 3000 }),
        statement('mal', '123', 'Q1', { tv: 1 }),
      ],
      works,
    );
    expect(built.links).toEqual([
      { workId: 'w1', origin: 'wikidata', target: tv(1001), ref: 'wikidata:Q900001' },
      {
        workId: 'w2',
        origin: 'wikidata',
        target: { kind: 'movie', tmdbId: 2002, season: null, seasonId: null, offset: null },
        ref: 'wikidata:Q900002',
      },
      { workId: 'w3', origin: 'wikidata', target: tv(3000, 3003), ref: 'wikidata:Q900003' },
    ]);
    expect(built.conflicts).toEqual({ resolvedByType: 0, ignored: 0, ignoredSample: [] });
  });

  it('[D-41] conflicting values keep the only one of the kind of the work, otherwise none', () => {
    const built = buildWikidataLinks(
      [
        // A movie work reached by two keys, one giving a series, the other a movie: the movie wins.
        statement('mal', '900002', 'Q900010', { tv: 9010 }),
        statement('anilist', '900002', 'Q900011', { movie: 9011 }),
        // A TV work with two series: both are of its kind, no link.
        statement('mal', '900001', 'Q900012', { tv: 9012 }),
        statement('anidb', '900001', 'Q900013', { tv: 9013 }),
        // A work of unknown type with a series and a movie: no link.
        statement('mal', '900004', 'Q900014', { tv: 9014, movie: 9015 }),
      ],
      works,
    );
    expect(built.links.map((link) => [link.workId, link.target.kind, link.target.tmdbId])).toEqual([
      ['w2', 'movie', 9011],
    ]);
    expect(built.conflicts).toEqual({
      resolvedByType: 1,
      ignored: 2,
      ignoredSample: ['mal:900001', 'mal:900004'],
    });
  });

  it('[D-41] the sample of ignored conflicts is limited to 20 works', () => {
    const many = new Map<string, MappedWork>();
    const statements: WikidataStatement[] = [];
    for (let index = 0; index < 25; index += 1) {
      many.set(`mal:${index}`, { workId: `w${index}`, type: 'TV', episodes: 1 });
      statements.push(statement('mal', `${index}`, `Q${index}`, { tv: 1, movie: 2 }));
      statements.push(statement('mal', `${index}`, `Q${index + 100}`, { tv: 3 }));
    }
    const built = buildWikidataLinks(statements, many);
    expect(built.conflicts.ignored).toBe(25);
    expect(built.conflicts.ignoredSample).toHaveLength(20);
  });
});

const entry = (anidbId: string, fields: Partial<AnimeListsEntry>): AnimeListsEntry => ({
  anidbId,
  tmdbTv: null,
  tmdbSeason: '',
  tmdbOffset: '',
  tmdbMovies: [],
  ...fields,
});

describe('Anime-Lists links', () => {
  const file = (entries: AnimeListsEntry[]) => ({ sha256: 'abc', entries });

  it('[D-41] tmdbtv gives a season and an offset, tmdbid a movie, absolute numbering the series', () => {
    const built = buildAnimeListsLinks(
      file([
        entry('900001', { tmdbTv: 1001, tmdbSeason: '2', tmdbOffset: '' }),
        entry('900006', { tmdbTv: 6006, tmdbSeason: 'a', tmdbOffset: '12' }),
        entry('900005', { tmdbMovies: [5005, 5006] }),
        entry('999999', { tmdbTv: 1 }),
      ]),
      works,
    );
    expect(built.links).toEqual([
      {
        workId: 'w1',
        origin: 'mapping',
        target: { kind: 'tv', tmdbId: 1001, season: 2, seasonId: null, offset: 0 },
        ref: 'anime-lists:abc',
      },
      {
        workId: 'w6',
        origin: 'mapping',
        target: { kind: 'tv', tmdbId: 6006, season: null, seasonId: null, offset: null },
        ref: 'anime-lists:abc',
      },
      {
        workId: 'w5',
        origin: 'mapping',
        target: { kind: 'movie', tmdbId: 5005, season: null, seasonId: null, offset: null },
        ref: 'anime-lists:abc',
      },
    ]);
    expect(built.multipleMovies).toBe(1);
  });

  it('[D-41] a movie or one-episode special pointing to season 0 is not written', () => {
    const built = buildAnimeListsLinks(
      file([
        entry('900005', { tmdbTv: 5005, tmdbSeason: '0', tmdbOffset: '3' }),
        entry('900006', { tmdbTv: 6006, tmdbSeason: '0', tmdbOffset: '3' }),
      ]),
      works,
    );
    expect(built.seasonZeroMoviesSkipped).toBe(1);
    expect(built.links.map((link) => link.workId)).toEqual(['w6']);
  });
});
