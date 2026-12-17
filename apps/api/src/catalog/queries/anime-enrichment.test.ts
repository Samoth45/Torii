// GET /anime/:id/enrichment read model (T-307) on an in-memory source and in-memory works.
import { animeEnrichmentSchema, err, ok } from '@torii/shared';
import type { AnimeEnrichmentQuery as AnimeEnrichmentOptions } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import type {
  AnimeEnrichmentParts,
  AnimeEnrichmentRecord,
  AnimeEnrichmentSource,
} from '../../sources/index.js';
import { AnimeEnrichmentQuery, synopsisFor } from './anime-enrichment.query.js';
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

const FR: AnimeEnrichmentOptions = { locale: 'fr', erotica: false };
const EN: AnimeEnrichmentOptions = { locale: 'en', erotica: false };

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

const fakeWorks = (anime: EnrichedAnime | null = { state: 'active', malId: MAL_ID }) => {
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
) => {
  const result = await new AnimeEnrichmentQuery(source, fakeWorks(anime).works).execute(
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
      (await run(fakeSource(), { locale: 'en', erotica })).enrichment.typedRelations?.map(
        (relation) => relation.name,
      );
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
    const noMalId = await run(fakeSource(), FR, { state: 'active', malId: null });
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
    for (const anime of [null, { state: 'excluded' as const, malId: MAL_ID }]) {
      const result = await new AnimeEnrichmentQuery(fakeSource(), fakeWorks(anime).works).execute(
        WORK,
        EN,
      );
      expect(result).toEqual({ ok: false, error: 'WORK_NOT_FOUND' });
    }
  });
});
