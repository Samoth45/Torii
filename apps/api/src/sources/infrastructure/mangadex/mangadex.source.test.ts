import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MANGADEX_PAUSE_SECONDS } from '../../../common/rate-limit/source-pause.js';
import { RedisSourcePause } from '../../../common/rate-limit/source-pause.redis.js';
import type { PauseRedis } from '../../../common/rate-limit/source-pause.redis.js';
import type { ErrorReporter } from '../../../common/observability/error-reporter.js';
import type { MangaContentFilter } from '../../application/ports/manga-source.js';
import { jsonReply, mangaDexTestRig } from '../../sources.testing.js';
import { FIXTURES_DIR, fixtureHttpGet } from '../http/fixture-http-get.js';
import type { HttpGet, HttpReply } from '../http/http-get.js';
import { disabledMangaSource } from './disabled-manga.source.js';
import { chapterCountOf, officialLinksOf } from './mangadex-parse.js';

const SOLO_LEVELING = '32d76d19-8a05-4db0-9fc2-e0b0648fe9d0';
const AUTHOR_ID = '820b13ef-dc7d-42b1-999a-65393b8b4040';
const PORNOGRAPHIC = 'c2c8e42b-b242-4c69-ad99-6b3ce4ad55de';
const STEEL_BALL_RUN = '1044287a-73df-48d0-b0b2-5327f32dd651';
const RANKED = [
  STEEL_BALL_RUN,
  'a9dd451c-3c45-4d66-a818-4e1b78855838',
  '0d4b349e-b7a2-4d63-9ce0-f864e790c4a2',
];

const NO_EROTICA: MangaContentFilter = { allowErotica: false };
const WITH_EROTICA: MangaContentFilter = { allowErotica: true };

const fixtures = (): HttpGet => fixtureHttpGet('mangadex');

const fixture = (file: string): { data: Record<string, unknown> } =>
  JSON.parse(readFileSync(join(FIXTURES_DIR, 'mangadex', file), 'utf8')) as {
    data: Record<string, unknown>;
  };

/** The Solo Leveling detail fixture under another content rating. */
const detailRated = (rating: string): HttpReply => {
  const detail = fixture('manga-detail.json');
  const attributes = detail.data.attributes as Record<string, unknown>;
  return jsonReply(200, {
    ...detail,
    data: { ...detail.data, attributes: { ...attributes, contentRating: rating } },
  });
};

const answering =
  (...replies: HttpReply[]): HttpGet =>
  () => {
    const reply = replies.length > 1 ? replies.shift() : replies[0];
    if (reply === undefined) throw new Error('no reply left');
    return Promise.resolve(reply);
  };

const ratingsOf = (url: string): string[] => new URL(url).searchParams.getAll('contentRating[]');

describe('MangaDex adapter', () => {
  it('[SRC-05] MangaDex requests always set content rating explicitly', async () => {
    const { source, urls } = mangaDexTestRig(fixtures());
    await source.search({ order: 'rating', limit: 100, offset: 0 }, NO_EROTICA);
    await source.search(
      { title: 'frieren', order: 'relevance', limit: 10, offset: 0 },
      WITH_EROTICA,
    );
    await source.findByIds([SOLO_LEVELING, STEEL_BALL_RUN], NO_EROTICA);
    await source.search(
      {
        authorOrArtist: '820b13ef-dc7d-42b1-999a-65393b8b4040',
        order: 'followedCount',
        limit: 20,
        offset: 0,
      },
      NO_EROTICA,
    );

    const lists = urls.filter((url) => new URL(url).pathname === '/manga');
    expect(lists).toHaveLength(4);
    expect(lists.map(ratingsOf)).toEqual([
      ['safe', 'suggestive'],
      ['safe', 'suggestive', 'erotica'],
      ['safe', 'suggestive'],
      ['safe', 'suggestive'],
    ]);
    expect(urls.some((url) => url.includes('pornographic'))).toBe(false);
  });

  it('[SRC-05] pornographic MangaDex response is treated as not found', async () => {
    // GET /manga/{id} does not filter: the recorded answer is a 200 with a pornographic work.
    const { source, cache } = mangaDexTestRig(fixtures());
    expect(await source.findById(PORNOGRAPHIC, WITH_EROTICA)).toEqual({ ok: true, value: null });
    expect([...cache.entries.values()].map((entry) => entry.data)).toEqual([null]);

    // In a list, the pornographic work is dropped; erotica only with PREF-02.
    const list = fixture('search-order-rating.json') as unknown as {
      data: Record<string, unknown>[];
    };
    const rated = (item: Record<string, unknown>, rating: string) => ({
      ...item,
      attributes: { ...(item.attributes as object), contentRating: rating },
    });
    const [first, second, third] = list.data;
    const mixed = jsonReply(200, {
      ...list,
      data: [rated(first!, 'pornographic'), rated(second!, 'erotica'), third],
    });
    const withList = mangaDexTestRig(answering(mixed));
    const page = await withList.source.search({ order: 'rating', limit: 3, offset: 0 }, NO_EROTICA);
    expect('value' in page && page.value.items.map((item) => item.id)).toEqual([RANKED[2]]);
    const allowed = await withList.source.search(
      { order: 'rating', limit: 3, offset: 0 },
      WITH_EROTICA,
    );
    expect('value' in allowed && allowed.value.items.map((item) => item.id)).toEqual([
      RANKED[1],
      RANKED[2],
    ]);

    // Erotica details: absent without PREF-02, served with it.
    const erotica = mangaDexTestRig(answering(detailRated('erotica')));
    expect(await erotica.source.findById(SOLO_LEVELING, NO_EROTICA)).toEqual({
      ok: true,
      value: null,
    });
    const shown = await erotica.source.findById(SOLO_LEVELING, WITH_EROTICA);
    expect('value' in shown && shown.value?.contentRating).toBe('erotica');
  });

  it('[SRC-02] two close requests make a single source call', async () => {
    const { source, urls } = mangaDexTestRig(fixtures());
    const [first, second] = await Promise.all([
      source.findById(SOLO_LEVELING, NO_EROTICA),
      source.findById(SOLO_LEVELING, NO_EROTICA),
    ]);
    const third = await source.findById(SOLO_LEVELING, NO_EROTICA);
    expect(urls).toHaveLength(1);
    for (const result of [first, second, third]) {
      expect('value' in result && result.value?.defaultTitle).toBe('Na Honjaman Level-Up');
    }

    await source.search({ order: 'rating', limit: 100, offset: 0 }, NO_EROTICA);
    await source.search({ order: 'rating', limit: 100, offset: 0 }, NO_EROTICA);
    await source.ratings(RANKED);
    await source.ratings([...RANKED].reverse());
    expect(urls).toHaveLength(3);
  });

  it('[SRC-06] MangaDex adapter waits for the shared outbound token', async () => {
    const { source, urls, tokens } = mangaDexTestRig(fixtures());
    let release!: () => void;
    tokens.gate = new Promise((resolve) => {
      release = resolve;
    });
    const pending = source.findById(SOLO_LEVELING, NO_EROTICA);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(tokens.requested).toEqual(['mangadex']);
    expect(urls).toHaveLength(0);
    release();
    await pending;
    expect(urls).toHaveLength(1);

    // No token (limit reached, or Redis down): the source is not called.
    const refused = mangaDexTestRig(fixtures());
    refused.tokens.granting = false;
    expect(await refused.source.findById(SOLO_LEVELING, NO_EROTICA)).toEqual({
      ok: false,
      error: 'SOURCE_UNAVAILABLE',
      details: undefined,
    });
    expect(refused.urls).toHaveLength(0);
  });

  it.each([429, 403])(
    '[SRC-06] MangaDex 429 or 403 pauses the source for 60 s (%i)',
    async (status) => {
      const rig = mangaDexTestRig(answering(jsonReply(status, { result: 'error' })));
      const refused = await rig.source.findById(SOLO_LEVELING, NO_EROTICA);
      expect('error' in refused && refused.error).toBe('SOURCE_UNAVAILABLE');
      expect(rig.pause.paused.get('mangadex')).toBe(MANGADEX_PAUSE_SECONDS);
      expect(MANGADEX_PAUSE_SECONDS).toBe(60);
      expect(rig.reporter.pauses).toEqual([
        { source: 'mangadex', httpStatus: status, seconds: 60 },
      ]);

      // While paused: no call at all, no token taken; a stale entry is served.
      await rig.cache.write(
        {
          source: 'mangadex',
          resource: 'manga',
          id: SOLO_LEVELING,
          durations: { freshSeconds: 1, servableSeconds: 2 },
        },
        { id: SOLO_LEVELING, contentRating: 'safe', defaultTitle: 'cached' },
      );
      rig.cache.age();
      const tokensBefore = rig.tokens.requested.length;
      const served = await rig.source.findById(SOLO_LEVELING, NO_EROTICA);
      expect('value' in served && served.value?.defaultTitle).toBe('cached');
      expect(rig.urls).toHaveLength(1);
      expect(rig.tokens.requested).toHaveLength(tokensBefore);

      // The Redis key: `{prefix}:pause:mangadex`, TTL 60 s.
      const calls: unknown[][] = [];
      const redis = {
        set: (...args: unknown[]) => {
          calls.push(args);
          return Promise.resolve('OK');
        },
        exists: () => Promise.resolve(1),
      } as unknown as PauseRedis;
      const pause = new RedisSourcePause(redis, 'ci', {} as ErrorReporter);
      await pause.pause('mangadex', MANGADEX_PAUSE_SECONDS);
      expect(calls).toEqual([['ci:pause:mangadex', 1, { ex: 60 }]]);
      expect(await pause.isPaused('mangadex')).toBe(true);
    },
  );

  it('[NFR-RES-04] a 400 with a plain text body is reported and answers source unavailable', async () => {
    const plain: HttpReply = {
      status: 400,
      contentType: 'text/plain',
      body: 'Non-feed limit query param may not be >100',
    };
    const rig = mangaDexTestRig(answering(plain));
    const result = await rig.source.search({ order: 'rating', limit: 100, offset: 0 }, NO_EROTICA);
    expect('error' in result && result.error).toBe('SOURCE_UNAVAILABLE');
    expect(rig.reporter.errors).toHaveLength(1);
    expect(rig.reporter.errors[0]).toMatchObject({
      source: 'mangadex',
      route: 'mangadex /manga',
      httpStatus: 400,
    });
    expect(String(rig.reporter.errors[0]?.error)).not.toContain('Non-feed');
    expect(rig.pause.paused.size).toBe(0);
  });

  it('[DISPO-03] only official MangaDex link keys are kept', () => {
    const links = {
      mal: '121496',
      al: '105398',
      ap: 'solo-leveling',
      kt: '54114',
      mu: '6z1uqw7',
      nu: 'solo-leveling',
      bl: '894605',
      unknown: 'https://example.com/unknown',
      engtl: 'https://mangaplus.shueisha.co.jp/titles/100171',
      raw: 'https://page.kakao.com/content/50866481',
      amz: 'https://www.amazon.co.jp/dp/B08Y8DYKS4',
      ebj: 'http://ebookjapan.yahoo.co.jp/books/621318',
      cdj: 'https://mangadex.org/title/32d76d19',
      bw: 'series/284416/list',
    };
    const official = {
      cr: 'https://www.crunchyroll.com/series/GG5H5XQ0D/dan-da-dan',
      other: 'https://cdn.mangadex.org/x',
    };
    expect(officialLinksOf(links, official)).toEqual([
      { key: 'engtl', url: 'https://mangaplus.shueisha.co.jp/titles/100171' },
      { key: 'raw', url: 'https://page.kakao.com/content/50866481' },
      { key: 'amz', url: 'https://www.amazon.co.jp/dp/B08Y8DYKS4' },
      { key: 'bw', url: 'https://bookwalker.jp/series/284416/list' },
      { key: 'cr', url: 'https://www.crunchyroll.com/series/GG5H5XQ0D/dan-da-dan' },
    ]);
    expect(officialLinksOf({}, {})).toEqual([]);
  });

  it('[NFR-MAINT-02] adapters run on recorded fixtures', async () => {
    const { source, reporter } = mangaDexTestRig(fixtures());

    const ranking = await source.search({ order: 'rating', limit: 100, offset: 0 }, NO_EROTICA);
    expect('value' in ranking && ranking.value.total).toBe(86_544);
    expect('value' in ranking && ranking.value.items.map((item) => item.id)).toEqual(RANKED);
    expect('value' in ranking && ranking.value.items[0]?.coverFile).toBe(
      '92e82cbb-de1e-47f0-a3ae-22f480a59994.jpg',
    );

    const popular = await source.search(
      { order: 'followedCount', limit: 100, offset: 0 },
      NO_EROTICA,
    );
    expect('value' in popular && popular.value.items[0]?.id).toBe(SOLO_LEVELING);

    const details = await source.findById(SOLO_LEVELING, NO_EROTICA);
    expect('value' in details && details.value).toMatchObject({
      defaultTitle: 'Na Honjaman Level-Up',
      contentRating: 'safe',
      status: 'completed',
      year: 2018,
      chapterCount: 200,
      malId: '121496',
      coverFile: 'e90bdc47-c8b9-4df7-b2c0-17641b645ee1.jpg',
      officialLinks: [{ key: 'raw', url: 'https://page.kakao.com/content/50866481' }],
    });
    expect('value' in details && details.value?.titles.en).toBe('Solo Leveling');
    expect('value' in details && details.value?.authors.map((author) => author.name)).toContain(
      'Chugong (추공)',
    );
    expect('value' in details && details.value?.artists).toHaveLength(2);

    const ratings = await source.ratings(RANKED);
    expect('value' in ratings && [...ratings.value]).toEqual([
      [RANKED[0], 9.71],
      [RANKED[1], 9.69],
      [RANKED[2], 9.67],
    ]);

    // A request with no recording reads as absent, never as a real call.
    expect(await source.findAuthor('820b13ef-dc7d-42b1-999a-65393b8b4040')).toEqual({
      ok: true,
      value: null,
    });
    expect(reporter.errors).toEqual([]);
  });

  it('[SRC-04] disabled source returns empty without error', async () => {
    const source = disabledMangaSource();
    expect(await source.search({ order: 'rating', limit: 20, offset: 0 }, NO_EROTICA)).toEqual({
      ok: true,
      value: { total: 0, items: [] },
    });
    expect(await source.findById(SOLO_LEVELING, WITH_EROTICA)).toEqual({ ok: true, value: null });
    expect(await source.findByIds([SOLO_LEVELING], NO_EROTICA)).toEqual({ ok: true, value: [] });
    expect(await source.findAuthor('820b13ef-dc7d-42b1-999a-65393b8b4040')).toEqual({
      ok: true,
      value: null,
    });
    const ratings = await source.ratings(RANKED);
    expect('value' in ratings && ratings.value.size).toBe(0);
  });

  it('[DISC-02] search filters, tag modes and order direction reach MangaDex', async () => {
    const { source, urls } = mangaDexTestRig(answering(jsonReply(200, { data: [], total: 0 })));
    await source.search(
      {
        title: 'solo',
        year: 2018,
        statuses: ['completed'],
        demographic: 'seinen',
        includedTags: ['tag-a', 'tag-b'],
        excludedTags: ['tag-c'],
        order: 'title',
        limit: 24,
        offset: 24,
      },
      NO_EROTICA,
    );
    await source.search({ order: 'year', limit: 24, offset: 0 }, NO_EROTICA);

    const [filtered, plain] = urls.map((url) => new URL(url).searchParams);
    expect(filtered?.get('title')).toBe('solo');
    expect(filtered?.get('year')).toBe('2018');
    expect(filtered?.getAll('status[]')).toEqual(['completed']);
    expect(filtered?.getAll('publicationDemographic[]')).toEqual(['seinen']);
    expect(filtered?.getAll('includedTags[]')).toEqual(['tag-a', 'tag-b']);
    expect(filtered?.get('includedTagsMode')).toBe('AND');
    expect(filtered?.getAll('excludedTags[]')).toEqual(['tag-c']);
    expect(filtered?.get('excludedTagsMode')).toBe('OR');
    expect(filtered?.get('order[title]')).toBe('asc');
    expect(filtered?.get('offset')).toBe('24');
    expect(filtered?.getAll('contentRating[]')).toEqual(['safe', 'suggestive']);
    expect(plain?.get('order[year]')).toBe('desc');
    expect(plain?.has('includedTagsMode')).toBe(false);
  });

  it('[CAT-05] works of a person are read with their authors and artists', async () => {
    const { source, urls } = mangaDexTestRig(answering(jsonReply(200, { data: [], total: 0 })));
    await source.search(
      { authorOrArtist: AUTHOR_ID, order: 'year', limit: 100, offset: 0 },
      NO_EROTICA,
    );
    await source.search({ title: 'solo', order: 'relevance', limit: 24, offset: 0 }, NO_EROTICA);
    const [byPerson, byTitle] = urls.map((url) => new URL(url).searchParams);
    expect(byPerson?.get('authorOrArtist')).toBe(AUTHOR_ID);
    expect(byPerson?.getAll('includes[]')).toEqual(['cover_art', 'author', 'artist']);
    expect(byTitle?.getAll('includes[]')).toEqual(['cover_art']);
  });

  it('[DISC-02] the MangaDex tag list is read once and cached', async () => {
    const tag = (id: string, name: string) => ({
      id,
      type: 'tag',
      attributes: { name: { en: name }, group: 'genre' },
    });
    const { source, urls } = mangaDexTestRig(
      answering(
        jsonReply(200, {
          result: 'ok',
          data: [tag('tag-action', 'Action'), { id: 'broken' }, tag('tag-scifi', 'Sci-Fi')],
        }),
      ),
    );
    const first = await source.tags();
    const second = await source.tags();
    expect('value' in first && first.value).toEqual([
      { id: 'tag-action', name: 'Action', group: 'genre' },
      { id: 'tag-scifi', name: 'Sci-Fi', group: 'genre' },
    ]);
    expect(second).toEqual(first);
    expect(urls.map((url) => new URL(url).pathname)).toEqual(['/manga/tag']);
  });

  it('[CAT-02] the chapter total is the last chapter of a completed work, read from its attributes', async () => {
    expect(chapterCountOf('completed', '200')).toBe(200);
    expect(chapterCountOf('completed', ' 12 ')).toBe(12);
    const { source, urls } = mangaDexTestRig(fixtures());
    const details = await source.findById(SOLO_LEVELING, NO_EROTICA);
    expect('value' in details && details.value?.chapterCount).toBe(200);
    // Never through the chapter endpoints.
    expect(urls.every((url) => !new URL(url).pathname.includes('chapter'))).toBe(true);
  });

  it('[LIST-03] a running work or an unusable last chapter gives no total, so no progress bound', () => {
    for (const status of ['ongoing', 'hiatus', 'cancelled', null])
      expect(chapterCountOf(status, '200')).toBeNull();
    for (const lastChapter of ['', '  ', '12.5', '0', '-3', 'abc', null, undefined])
      expect(chapterCountOf('completed', lastChapter)).toBeNull();
  });
});
