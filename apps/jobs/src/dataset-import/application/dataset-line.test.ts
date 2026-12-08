import { describe, expect, it } from 'vitest';

import {
  fingerprintOf,
  parseEntryLine,
  parseMetadataLine,
  stableStringify,
} from './dataset-line.js';
import { toSourceId } from './url-patterns.js';

const METADATA =
  '{"$schema":"https://raw.githubusercontent.com/cedya77/anime-offline-database/refs/tags/2026-47/schemas/anime-offline-database.jsonl.schema.json","license":{"name":"ODbL","url":"x"},"repository":"https://github.com/cedya77/anime-offline-database","scoreRange":{"minInclusive":1.0,"maxInclusive":10.0},"lastUpdate":"2026-11-22"}';

const entry = (overrides: Record<string, unknown> = {}): string =>
  JSON.stringify({
    sources: ['https://myanimelist.net/anime/1', 'https://anidb.net/anime/23'],
    title: 'Cowboy Bebop',
    type: 'TV',
    episodes: 26,
    status: 'FINISHED',
    animeSeason: { season: 'SPRING', year: 1998 },
    picture: 'https://cdn.myanimelist.net/images/anime/4/19644.jpg',
    thumbnail: 'https://cdn.myanimelist.net/images/anime/4/19644t.jpg',
    duration: { value: 1440, unit: 'SECONDS' },
    score: { arithmeticGeometricMean: 8.75, arithmeticMean: 8.76, median: 8.8 },
    synonyms: ['カウボーイビバップ'],
    studios: ['sunrise'],
    producers: ['bandai visual'],
    relatedAnime: ['https://myanimelist.net/anime/5'],
    tags: ['space'],
    ...overrides,
  });

describe('URL patterns', () => {
  it('[SRC-01] converts every dataset provider URL to a source:value pair', () => {
    expect(
      [
        'https://myanimelist.net/anime/51478',
        'https://anilist.co/anime/142051',
        'https://anidb.net/anime/10143',
        'https://kitsu.app/anime/47450',
        'https://anime-planet.com/anime/raise-a-suilen-nvade-show',
        'https://anisearch.com/anime/9010',
        'https://livechart.me/anime/12932',
        'https://simkl.com/anime/48858',
        'https://animenewsnetwork.com/encyclopedia/anime.php?id=32920',
        'https://animecountdown.com/48858',
      ].map(toSourceId),
    ).toEqual([
      'mal:51478',
      'anilist:142051',
      'anidb:10143',
      'kitsu:47450',
      'anime_planet:raise-a-suilen-nvade-show',
      'anisearch:9010',
      'livechart:12932',
      'simkl:48858',
      'ann:32920',
      'animecountdown:48858',
    ]);
  });

  it('[SRC-01] patterns are anchored: another domain or a suffix is not recognized', () => {
    expect(toSourceId('https://kitsu.io/anime/47450')).toBeNull();
    expect(toSourceId('https://myanimelist.net/anime/1/cowboy-bebop')).toBeNull();
    expect(toSourceId('http://myanimelist.net/anime/1')).toBeNull();
    expect(toSourceId('https://anime-planet.com/anime/001')).toBe('anime_planet:001');
  });
});

describe('dataset lines', () => {
  it('[SRC-01] the release is read in the $schema URL of the metadata line', () => {
    expect(parseMetadataLine(METADATA)).toEqual({ release: '2026-47', lastUpdate: '2026-11-22' });
    expect(parseMetadataLine(entry())).toBeNull();
  });

  it('[SRC-01] the fingerprint ignores the score and the key order', () => {
    const base = parseEntryLine(entry(), 1);
    const otherScore = parseEntryLine(
      entry({ score: { arithmeticGeometricMean: 8.9, arithmeticMean: 8.9, median: 9 } }),
      1,
    );
    const noScore = parseEntryLine(entry({ score: undefined }), 1);
    const reordered = parseEntryLine(
      JSON.stringify(
        Object.fromEntries(
          Object.entries(JSON.parse(entry()) as Record<string, unknown>).reverse(),
        ),
      ),
      1,
    );
    expect(otherScore.entry.fingerprint).toBe(base.entry.fingerprint);
    expect(noScore.entry.fingerprint).toBe(base.entry.fingerprint);
    expect(reordered.entry.fingerprint).toBe(base.entry.fingerprint);
    expect(parseEntryLine(entry({ episodes: 25 }), 1).entry.fingerprint).not.toBe(
      base.entry.fingerprint,
    );
  });

  it('[SRC-01] an entry carries its source ids and MAL ids, unknown URLs are counted', () => {
    const parsed = parseEntryLine(
      entry({
        sources: [
          'https://myanimelist.net/anime/63893',
          'https://myanimelist.net/anime/65501',
          'https://kitsu.io/anime/1',
        ],
        relatedAnime: ['https://anilist.co/anime/5', 'https://example.org/anime/5'],
      }),
      7,
    );
    expect(parsed.entry).toMatchObject({
      lineNo: 7,
      sourceIds: ['mal:63893', 'mal:65501'],
      malIds: ['63893', '65501'],
    });
    expect(parsed.entry.sources).toHaveLength(3);
    expect(parsed).toMatchObject({ urls: 5, unmatchedUrls: 2 });
  });

  it('[SRC-01] image hosts outside the CSP are reported, the dataset placeholder is not', () => {
    expect(parseEntryLine(entry(), 1).unknownImageHosts).toEqual([]);
    expect(
      parseEntryLine(
        entry({
          picture:
            'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic.png',
          thumbnail:
            'https://raw.githubusercontent.com/cedya77/anime-offline-database/main/pics/no_pic_thumbnail.png',
        }),
        1,
      ).unknownImageHosts,
    ).toEqual([]);
    expect(
      parseEntryLine(
        entry({
          picture: 'https://img.example.org/a.jpg',
          thumbnail: 'https://img.example.org/b.jpg',
        }),
        1,
      ).unknownImageHosts,
    ).toEqual(['img.example.org']);
  });

  it('[SRC-01] a line that is not a dataset entry is rejected', () => {
    expect(() => parseEntryLine('{"title":"x"}', 1)).toThrow(/line 1/);
    expect(() => parseEntryLine('not json', 2)).toThrow(/line 2/);
  });

  it('[D-38] stable serialization sorts object keys at every depth and keeps array order', () => {
    expect(stableStringify({ b: [3, { d: 1, c: 2 }], a: null })).toBe(
      '{"a":null,"b":[3,{"c":2,"d":1}]}',
    );
    expect(fingerprintOf({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });
});
