import { describe, expect, it } from 'vitest';

import {
  JIKAN_MIN_PAUSE_SECONDS,
  jikanPauseSeconds,
} from '../../../common/rate-limit/source-pause.js';
import { jikanTestRig, jsonReply } from '../../sources.testing.js';
import { fixtureHttpGet } from '../http/fixture-http-get.js';
import type { HttpGet, HttpReply } from '../http/http-get.js';
import { disabledAnimeEnrichmentSource } from './disabled-anime-enrichment.source.js';
import { cleanSynopsis, parseFull, relationTypeOf } from './jikan-parse.js';

/** Attack on Titan (`/full` recorded), Frieren (`/characters` and `/staff` recorded), Death Note. */
const ATTACK_ON_TITAN = 16498;
const FRIEREN = 52991;
const DEATH_NOTE = 1535;

const fixtures = (): HttpGet => fixtureHttpGet('jikan');

const answering =
  (reply: HttpReply): HttpGet =>
  () =>
    Promise.resolve(reply);

const valueOf = <T>(result: { ok: true; value: T } | { ok: false }): T => {
  if (!result.ok) throw new Error('expected a value');
  return result.value;
};

describe('Jikan adapter (Tenrai)', () => {
  it('[ADR-029] an anime with an empty cache costs three calls, then none', async () => {
    const { source, urls, tokens } = jikanTestRig(fixtures());
    await source.enrichment(ATTACK_ON_TITAN);
    expect(urls.sort()).toEqual([
      'https://api.tenrai.org/v1/anime/16498/characters',
      'https://api.tenrai.org/v1/anime/16498/full',
      'https://api.tenrai.org/v1/anime/16498/staff',
    ]);
    expect(tokens.requested).toEqual(['jikan', 'jikan', 'jikan']);
    await source.enrichment(ATTACK_ON_TITAN);
    expect(urls).toHaveLength(3);
  });

  it('[LANG-02] English and French titles are read from titles, unknown fields ignored', async () => {
    const { source } = jikanTestRig(fixtures());
    const anime = valueOf((await source.enrichment(ATTACK_ON_TITAN)).anime);
    expect(anime).not.toBeNull();
    expect(Object.keys(anime ?? {}).sort()).toEqual(['relations', 'synopsis', 'titles']);
    expect(anime?.titles).toEqual({ en: 'Attack on Titan', fr: "L'Attaque des Titans" });
    expect(anime?.synopsis).toMatch(/^Centuries ago, mankind/);
    const deathNote = valueOf((await source.enrichment(DEATH_NOTE)).anime);
    expect(deathNote?.titles).toEqual({ en: 'Death Note' });
  });

  it('[CAT-04] relations are typed from /full, each with its media type', async () => {
    const { source } = jikanTestRig(fixtures());
    const anime = valueOf((await source.enrichment(ATTACK_ON_TITAN)).anime);
    expect(anime?.relations).toEqual([
      { type: 'sequel', mediaType: 'anime', malId: 25777, name: 'Shingeki no Kyojin Season 2' },
      { type: 'adaptation', mediaType: 'manga', malId: 23390, name: 'Shingeki no Kyojin' },
      { type: 'side_story', mediaType: 'anime', malId: 18397, name: 'Shingeki no Kyojin OVA' },
      {
        type: 'spin_off',
        mediaType: 'anime',
        malId: 25781,
        name: 'Shingeki no Kyojin: Kuinaki Sentaku',
      },
      { type: 'spin_off', mediaType: 'anime', malId: 31374, name: 'Shingeki! Kyojin Chuugakkou' },
    ]);
    expect(relationTypeOf('Alternative Version')).toBe('alternative_version');
    expect(relationTypeOf('Something New')).toBe('other');
  });

  it('[CAT-07] characters and staff are read without images nor voice actors', async () => {
    const { source } = jikanTestRig(fixtures());
    const parts = await source.enrichment(FRIEREN);
    expect(valueOf(parts.characters)).toEqual([
      { name: 'Fern', role: 'main' },
      { name: 'Frieren', role: 'main' },
      { name: 'Stark', role: 'main' },
    ]);
    expect(valueOf(parts.staff)).toEqual([
      { name: 'Aoki, Haruka', positions: ['Producer'] },
      { name: 'Itou, Yuukou', positions: ['Producer'] },
      { name: 'Iwasa, Naoki', positions: ['Producer'] },
    ]);
  });

  it('[ADR-029] an anime unknown to the source is absent, not an error', async () => {
    const { source, reporter } = jikanTestRig(fixtures());
    const parts = await source.enrichment(999_999_999);
    expect(parts).toEqual({
      anime: { ok: true, value: null },
      characters: { ok: true, value: null },
      staff: { ok: true, value: null },
    });
    expect(reporter.errors).toEqual([]);
  });

  it('[ADR-029] a 429 pauses the source for its Retry-After, 60 s at least', async () => {
    const tooMany: HttpReply = {
      ...jsonReply(429, { type: 'RateLimitException' }),
      retryAfter: '90',
    };
    const { source, pause, reporter } = jikanTestRig(answering(tooMany));
    const parts = await source.enrichment(ATTACK_ON_TITAN);
    expect(parts.anime).toEqual({ ok: false, error: 'SOURCE_UNAVAILABLE' });
    expect(pause.paused.get('jikan')).toBe(90);
    expect(reporter.pauses[0]).toEqual({ source: 'jikan', httpStatus: 429, seconds: 90 });

    const now = Date.parse('2026-12-17T10:00:00Z');
    expect(jikanPauseSeconds(null, now)).toBe(JIKAN_MIN_PAUSE_SECONDS);
    expect(jikanPauseSeconds('5', now)).toBe(60);
    expect(jikanPauseSeconds('Thu, 17 Dec 2026 10:02:00 GMT', now)).toBe(120);
    expect(jikanPauseSeconds('soon', now)).toBe(60);
  });

  it('[ADR-029] a paused source is not called, and serves its stale cache', async () => {
    const { source, urls, pause, cache } = jikanTestRig(fixtures());
    await source.enrichment(ATTACK_ON_TITAN);
    cache.age();
    await pause.pause('jikan', 60);
    const parts = await source.enrichment(ATTACK_ON_TITAN);
    expect(urls).toHaveLength(3);
    expect(valueOf(parts.anime)?.titles.en).toBe('Attack on Titan');

    const empty = jikanTestRig(fixtures());
    await empty.pause.pause('jikan', 60);
    expect((await empty.source.enrichment(ATTACK_ON_TITAN)).anime.ok).toBe(false);
    expect(empty.urls).toEqual([]);
  });

  it('[ADR-029] a failing source is reported and answers unavailable', async () => {
    const { source, reporter } = jikanTestRig(answering(jsonReply(500, {})));
    const parts = await source.enrichment(ATTACK_ON_TITAN);
    expect(parts.staff.ok).toBe(false);
    expect(reporter.errors.map((error) => error.route).sort()).toEqual([
      'jikan /anime/{id}/characters',
      'jikan /anime/{id}/full',
      'jikan /anime/{id}/staff',
    ]);
  });

  it('[ADR-029] the MAL Rewrite mention is removed from the synopsis', () => {
    expect(cleanSynopsis('A story.\n\n[Written by MAL Rewrite]')).toBe('A story.');
    expect(cleanSynopsis('[Written by MAL Rewrite]')).toBeNull();
    expect(cleanSynopsis(null)).toBeNull();
    expect(parseFull({ data: { titles: 'none', synopsis: 3, relations: null } })).toEqual({
      titles: {},
      synopsis: null,
      relations: [],
    });
  });

  it('[SRC-04] disabled Jikan calls nothing and answers absent parts', async () => {
    const source = disabledAnimeEnrichmentSource();
    expect(source.enabled).toBe(false);
    expect(await source.enrichment(ATTACK_ON_TITAN)).toEqual({
      anime: { ok: true, value: null },
      characters: { ok: true, value: null },
      staff: { ok: true, value: null },
    });
  });
});
