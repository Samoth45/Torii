// GET /anime/:id/enrichment read model (T-307) on an in-memory source and in-memory works.
import { animeEnrichmentSchema, err, ok } from '@torii/shared';
import type { AnimeEnrichmentQuery as AnimeEnrichmentOptions } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import type {
  AnimeEnrichmentParts,
  AnimeEnrichmentRecord,
  AnimeEnrichmentSource,
  AnimeTmdbView,
  MatchedWork,
} from '../../sources/index.js';
import { AnimeEnrichmentQuery, synopsisFor } from './anime-enrichment.query.js';
import type { TmdbLookup } from './anime-enrichment.query.js';
import { refKey } from './anime-enrichment.sql.js';
import type {
  AnimeEnrichmentWorks,
  EnrichedAnime,
  RelationRef,
  RelationTarget,
} from './anime-enrichment.sql.js';

const WORK = '0190a8b2-7c3e-7f00-8000-000000000001';
const SEQUEL = '0190a8b2-7c3e-7f00-8000-000000000002';
const EROTIC_WORK = '0190a8b2-7c3e-7f00-8000-000000000003';
const EXCLUDED_WORK = '0190a8b2-7c3e-7f00-8000-000000000004';
const MANGA_WORK = '0190a8b2-7c3e-7f00-8000-000000000005';
const MANGADEX_ID = '304ceac3-8cdb-4fe7-acf7-2b6ff7a60613';
const MAL_ID = 16498;

const FR: AnimeEnrichmentOptions = { locale: 'fr', erotica: false, country: null };
const EN: AnimeEnrichmentOptions = { locale: 'en', erotica: false, country: null };

const RECORD: AnimeEnrichmentRecord = {
  titles: { en: 'Attack on Titan', fr: "L'Attaque des Titans" },
  synopsis: 'Centuries ago, mankind was slaughtered.',
  relations: [
    { type: 'sequel', mediaType: 'anime', malId: 25777, name: 'Season 2' },
    { type: 'side_story', mediaType: 'anime', malId: 77777, name: 'Unknown OVA' },
    { type: 'adaptation', mediaType: 'manga', malId: 23390, name: 'Shingeki no Kyojin' },
    { type: 'spin_off', mediaType: 'manga', malId: 23391, name: 'Spin-off manga' },
    { type: 'other', mediaType: 'anime', malId: 66666, name: 'Erotic OVA' },
    { type: 'other', mediaType: 'anime', malId: 55555, name: 'Excluded OVA' },
    { type: 'sequel', mediaType: 'anime', malId: 25777, name: 'Season 2' },
  ],
};

const fullParts = (): AnimeEnrichmentParts => ({
  anime: ok(RECORD),
  characters: ok([{ name: 'Eren Yeager', role: 'main' }]),
  staff: ok([{ name: 'Araki, Tetsurou', positions: ['Director'] }]),
});

const fakeSource = (
  parts: AnimeEnrichmentParts = fullParts(),
  enabled = true,
): AnimeEnrichmentSource & { asked: number[] } => {
  const asked: number[] = [];
  return {
    enabled,
    asked,
    enrichment: (malId) => {
      asked.push(malId);
      return Promise.resolve(parts);
    },
  };
};

const target = (workId: string, overrides: Partial<RelationTarget> = {}): RelationTarget => ({
  workId,
  state: 'active',
  contentRating: 'safe',
  mangadexId: null,
  ...overrides,
});

const TARGETS = new Map<string, RelationTarget>([
  [refKey({ mediaType: 'anime', malId: 25777 }), target(SEQUEL)],
  [refKey({ mediaType: 'anime', malId: 66666 }), target(EROTIC_WORK, { contentRating: 'erotica' })],
  [refKey({ mediaType: 'anime', malId: 55555 }), target(EXCLUDED_WORK, { state: 'excluded' })],
  [refKey({ mediaType: 'manga', malId: 23390 }), target(MANGA_WORK, { mangadexId: MANGADEX_ID })],
  [refKey({ mediaType: 'manga', malId: 23391 }), target(MANGA_WORK)],
]);

const MATCHED: MatchedWork = {
  title: 'Shingeki no Kyojin',
  synonyms: [],
  year: 2013,
  type: 'TV',
  episodes: 25,
};

const NO_TMDB: AnimeTmdbView = {
  synopsis: null,
  bannerUrl: null,
  availability: null,
  availabilityStatus: 'unknown',
  complete: true,
};

const TMDB_FR = 'Dans un monde ravagé par des titans.';
const BANNER = 'https://image.tmdb.org/t/p/w1280/rqbCbjB19amtOtFQbb3K2lgm2zv.jpg';

const LISTED: AnimeTmdbView = {
  synopsis: { scope: 'title', fr: TMDB_FR },
  bannerUrl: BANNER,
  availability: {
    country: 'FR',
    providers: [{ id: 8, name: 'Netflix', logoUrl: null, offers: ['flatrate'] }],
    seriesFallback: false,
    link: 'https://www.themoviedb.org/tv/1429-jin-ji-no-ju-ren/watch?locale=FR',
  },
  availabilityStatus: 'listed',
  complete: true,
};

const fakeTmdb = (view: AnimeTmdbView = NO_TMDB): TmdbLookup & { asked: (string | null)[] } => {
  const asked: (string | null)[] = [];
  return {
    asked,
    resolve: (_workId, _work, country) => {
      asked.push(country);
      return Promise.resolve(view);
    },
  };
};

const fakeWorks = (
  anime: EnrichedAnime | null = { state: 'active', malId: MAL_ID, matched: MATCHED },
) => {
  const asked: RelationRef[][] = [];
  const works: AnimeEnrichmentWorks = {
    animeOf: () => Promise.resolve(anime),
    targetsOf: (refs) => {
      asked.push([...refs]);
      return Promise.resolve(TARGETS);
    },
  };
  return { works, asked };
};

const run = async (
  source: AnimeEnrichmentSource,
  options: AnimeEnrichmentOptions = EN,
  anime?: EnrichedAnime | null,
  tmdb: TmdbLookup = fakeTmdb(),
) => {
  const result = await new AnimeEnrichmentQuery(source, tmdb, fakeWorks(anime).works).execute(
    WORK,
    options,
  );
  if (!result.ok) throw new Error(result.error);
  animeEnrichmentSchema.parse(result.value.enrichment);
  return result.value;
};

describe('GET /anime/:id/enrichment read model', () => {
  it('[CAT-07][SRC-04] details render without characters when Jikan is disabled', async () => {
    const source = fakeSource(fullParts(), false);
    const { enrichment, complete } = await run(source);
    expect(source.asked).toEqual([]);
    expect(enrichment).toEqual({
      titles: null,
      synopsis: null,
      bannerUrl: null,
      typedRelations: null,
      characters: null,
      staff: null,
      availability: null,
      availabilityStatus: 'unknown',
      attributions: [],
    });
    expect(complete).toBe(true);
  });

  it('[CAT-07] characters and staff are null when the source is down, the rest is served', async () => {
    const parts: AnimeEnrichmentParts = {
      ...fullParts(),
      characters: err('SOURCE_UNAVAILABLE'),
      staff: err('SOURCE_UNAVAILABLE'),
    };
    const { enrichment, complete } = await run(fakeSource(parts));
    expect(enrichment.characters).toBeNull();
    expect(enrichment.staff).toBeNull();
    expect(enrichment.titles).toEqual({ en: 'Attack on Titan', fr: "L'Attaque des Titans" });
    expect(complete).toBe(false);
  });

  it('[CAT-04] relation to a work outside the catalog has no link', async () => {
    const { enrichment } = await run(fakeSource());
    expect(enrichment.typedRelations).toEqual([
      { type: 'sequel', mediaType: 'anime', name: 'Season 2', workId: SEQUEL },
      { type: 'side_story', mediaType: 'anime', name: 'Unknown OVA', workId: null },
      {
        type: 'adaptation',
        mediaType: 'manga',
        name: 'Shingeki no Kyojin',
        workId: MANGA_WORK,
        mangadexId: MANGADEX_ID,
      },
      { type: 'spin_off', mediaType: 'manga', name: 'Spin-off manga', workId: null },
    ]);
  });

  it('[SRC-05] excluded related works are never listed, erotic ones only with erotica', async () => {
    const names = async (erotica: boolean) =>
      (
        await run(fakeSource(), { locale: 'en', erotica, country: null })
      ).enrichment.typedRelations?.map((relation) => relation.name);
    expect(await names(true)).toContain('Erotic OVA');
    expect(await names(false)).not.toContain('Erotic OVA');
    expect(await names(true)).not.toContain('Excluded OVA');
  });

  it('[LANG-02] default title alone when localized titles are unavailable', async () => {
    const down: AnimeEnrichmentParts = {
      anime: err('SOURCE_UNAVAILABLE'),
      characters: err('SOURCE_UNAVAILABLE'),
      staff: err('SOURCE_UNAVAILABLE'),
    };
    const { enrichment, complete } = await run(fakeSource(down), FR);
    expect(enrichment.titles).toBeNull();
    expect(enrichment.attributions).toEqual([]);
    expect(complete).toBe(false);
    const noMalId = await run(fakeSource(), FR, { state: 'active', malId: null, matched: MATCHED });
    expect(noMalId.enrichment.titles).toBeNull();
  });

  it('[LANG-02] English and French titles are given when the source has them', async () => {
    const { enrichment } = await run(fakeSource(), FR);
    expect(enrichment.titles).toEqual({ en: 'Attack on Titan', fr: "L'Attaque des Titans" });
  });

  it('[LANG-03] synopsis falls back to the other interface language', async () => {
    const { enrichment } = await run(fakeSource(), FR);
    expect(enrichment.synopsis).toEqual({
      text: 'Centuries ago, mankind was slaughtered.',
      language: 'en',
    });
    expect(synopsisFor('en', { fr: 'Il y a des siècles.' })).toEqual({
      text: 'Il y a des siècles.',
      language: 'fr',
    });
    expect(synopsisFor('fr', { fr: 'Il y a des siècles.', en: 'Centuries ago.' })).toEqual({
      text: 'Il y a des siècles.',
      language: 'fr',
    });
    expect(synopsisFor('fr', {})).toBeNull();
  });

  it('[ADR-029] blocks from Jikan are credited to MyAnimeList via Tenrai', async () => {
    const { enrichment } = await run(fakeSource());
    expect(enrichment.attributions).toEqual([
      {
        source: 'myanimelist',
        via: 'tenrai',
        blocks: ['titles', 'synopsis', 'typedRelations', 'characters', 'staff'],
      },
    ]);
  });

  it('[SRC-05] an unknown or excluded anime answers WORK_NOT_FOUND', async () => {
    for (const anime of [null, { state: 'excluded' as const, malId: MAL_ID, matched: MATCHED }]) {
      const tmdb = fakeTmdb();
      const result = await new AnimeEnrichmentQuery(
        fakeSource(),
        tmdb,
        fakeWorks(anime).works,
      ).execute(WORK, EN);
      expect(result).toEqual({ ok: false, error: 'WORK_NOT_FOUND' });
      expect(tmdb.asked).toEqual([]);
    }
  });

  it('[LANG-03] French synopsis comes from TMDB', async () => {
    const { enrichment } = await run(fakeSource(), FR, undefined, fakeTmdb(LISTED));
    expect(enrichment.synopsis).toEqual({ text: TMDB_FR, language: 'fr' });
    // In English, the work's own English synopsis (Jikan) comes first.
    const english = await run(fakeSource(), EN, undefined, fakeTmdb(LISTED));
    expect(english.enrichment.synopsis).toEqual({
      text: 'Centuries ago, mankind was slaughtered.',
      language: 'en',
    });
  });

  it('[LANG-03] sequel shows the season synopsis, never the series one', async () => {
    const season = (synopsis: AnimeTmdbView['synopsis']) => fakeTmdb({ ...LISTED, synopsis });
    const englishSeason = await run(
      fakeSource(),
      FR,
      undefined,
      season({ scope: 'season', en: 'The truth about the Titans.' }),
    );
    expect(englishSeason.enrichment.synopsis).toEqual({
      text: 'The truth about the Titans.',
      language: 'en',
    });
    // No season synopsis: Jikan's English one, still not the series' French one.
    const none = await run(fakeSource(), FR, undefined, season({ scope: 'season' }));
    expect(none.enrichment.synopsis).toEqual({
      text: 'Centuries ago, mankind was slaughtered.',
      language: 'en',
    });
  });

  it('[DISPO-01] availability is credited to JustWatch, synopsis and banner to TMDB', async () => {
    const tmdb = fakeTmdb(LISTED);
    const { enrichment } = await run(
      fakeSource(),
      { locale: 'fr', erotica: false, country: 'FR' },
      undefined,
      tmdb,
    );
    expect(tmdb.asked).toEqual(['FR']);
    expect(enrichment.availability).toEqual(LISTED.availability);
    expect(enrichment.availabilityStatus).toBe('listed');
    expect(enrichment.attributions).toEqual([
      {
        source: 'myanimelist',
        via: 'tenrai',
        blocks: ['titles', 'typedRelations', 'characters', 'staff'],
      },
      { source: 'tmdb', blocks: ['synopsis', 'bannerUrl'] },
      { source: 'justwatch', via: 'tmdb', blocks: ['availability'] },
    ]);
  });

  it('[UI-09] banner url is returned when TMDB has one', async () => {
    const { enrichment } = await run(fakeSource(), FR, undefined, fakeTmdb(LISTED));
    expect(enrichment.bannerUrl).toBe(BANNER);
    const none = await run(fakeSource(), FR, undefined, fakeTmdb());
    expect(none.enrichment.bannerUrl).toBeNull();
  });

  it('[DISPO-01] unmapped anime reports unknown availability, even without Jikan', async () => {
    const { enrichment, complete } = await run(
      fakeSource(fullParts(), false),
      { locale: 'fr', erotica: false, country: 'FR' },
      undefined,
      fakeTmdb(),
    );
    expect(enrichment.availability).toBeNull();
    expect(enrichment.availabilityStatus).toBe('unknown');
    expect(complete).toBe(true);
    const down = await run(
      fakeSource(),
      FR,
      undefined,
      fakeTmdb({ ...NO_TMDB, availabilityStatus: 'source_unavailable', complete: false }),
    );
    expect(down.complete).toBe(false);
  });
});
