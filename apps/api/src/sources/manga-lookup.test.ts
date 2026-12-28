import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ok, verifyCoverSignature } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { FIXTURES_DIR, fixtureHttpGet } from './infrastructure/http/fixture-http-get.js';
import type { HttpGet } from './infrastructure/http/http-get.js';
import { jsonReply, mangaDexTestRig } from './sources.testing.js';
import type { MangaRecord, MangaSource } from './application/ports/manga-source.js';
import { MangaLookup } from './application/queries/manga-lookup.query.js';

const SECRET = 'image-proxy-secret-for-tests-0123456789';
const SOLO_LEVELING = '32d76d19-8a05-4db0-9fc2-e0b0648fe9d0';
const SOLO_COVER = 'e90bdc47-c8b9-4df7-b2c0-17641b645ee1.jpg';
const PORNOGRAPHIC = 'c2c8e42b-b242-4c69-ad99-6b3ce4ad55de';

/** Recorded responses, plus the Solo Leveling details under the given rating for `eroticaId`. */
const withEroticaWork = (eroticaId: string): HttpGet => {
  const recorded = fixtureHttpGet('mangadex');
  const detail = JSON.parse(
    readFileSync(join(FIXTURES_DIR, 'mangadex', 'manga-detail.json'), 'utf8'),
  ) as { data: { attributes: Record<string, unknown> } };
  const erotica = {
    ...detail,
    data: {
      ...detail.data,
      id: eroticaId,
      attributes: { ...detail.data.attributes, contentRating: 'erotica' },
    },
  };
  return (url, headers) =>
    new URL(url).pathname === `/manga/${eroticaId}`
      ? Promise.resolve(jsonReply(200, erotica))
      : recorded(url, headers);
};

const record = (id: string, overrides: Partial<MangaRecord> = {}): MangaRecord => ({
  id,
  defaultTitle: `Work ${id}`,
  titles: {},
  descriptions: {},
  contentRating: 'safe',
  status: null,
  demographic: null,
  year: null,
  originalLanguage: null,
  chapterCount: null,
  tags: [],
  authors: [],
  artists: [],
  malId: null,
  officialLinks: [],
  coverFile: `${id}.jpg`,
  ...overrides,
});

/** Another adapter of the port, in memory: what a replacement source would look like. */
class InMemoryMangaSource implements MangaSource {
  constructor(private readonly works: readonly MangaRecord[]) {}

  search() {
    return Promise.resolve(ok({ total: this.works.length, items: this.works }));
  }

  findById(id: string) {
    return Promise.resolve(ok(this.works.find((work) => work.id === id) ?? null));
  }

  findByIds(ids: readonly string[]) {
    return Promise.resolve(ok(this.works.filter((work) => ids.includes(work.id))));
  }

  findAuthor() {
    return Promise.resolve(ok(null));
  }

  ratings(ids: readonly string[]) {
    return Promise.resolve(ok(new Map(ids.map((id) => [id, 8.5] as const))));
  }

  tags() {
    return Promise.resolve(ok([]));
  }
}

describe('MangaLookup', () => {
  it('[SRC-05] cover url is signed only for accepted works', async () => {
    const eroticaId = '11111111-2222-4333-8444-555555555555';
    const { source } = mangaDexTestRig(withEroticaWork(eroticaId));
    const lookup = new MangaLookup(source, SECRET);

    const accepted = await lookup.details(SOLO_LEVELING, { allowErotica: false });
    const cover = 'value' in accepted ? accepted.value?.cover : undefined;
    expect(cover?.small).toMatch(
      new RegExp(`^/img/md/[\\w-]{22}/${SOLO_LEVELING}/${SOLO_COVER}\\.256\\.jpg$`),
    );
    expect(cover?.large).toMatch(/\.512\.jpg$/);
    const signature = cover?.small.split('/')[3] ?? '';
    expect(await verifyCoverSignature(SECRET, SOLO_LEVELING, SOLO_COVER, signature)).toBe(true);

    // Pornographic: absent whatever PREF-02, so nothing is signed.
    expect(await lookup.details(PORNOGRAPHIC, { allowErotica: true })).toEqual({
      ok: true,
      value: null,
    });
    // Erotica: signed only with PREF-02.
    expect(await lookup.details(eroticaId, { allowErotica: false })).toEqual({
      ok: true,
      value: null,
    });
    const shown = await lookup.details(eroticaId, { allowErotica: true });
    expect('value' in shown && shown.value?.cover?.small).toContain(`/${eroticaId}/`);

    // Even if an adapter let an erotica work through, the use case would not sign it.
    const leaky = new MangaLookup(
      new InMemoryMangaSource([record('w1', { contentRating: 'erotica' })]),
      SECRET,
    );
    expect(await leaky.details('w1', { allowErotica: false })).toEqual({ ok: true, value: null });
    const page = await leaky.search(
      { order: 'rating', limit: 10, offset: 0 },
      { allowErotica: false },
    );
    expect('value' in page && page.value.items).toEqual([]);
  });

  it('[NFR-RES-03] swapping an adapter needs no use-case change', async () => {
    const filter = { allowErotica: false };
    const query = { order: 'rating', limit: 100, offset: 0 } as const;

    const onMangaDex = new MangaLookup(mangaDexTestRig(fixtureHttpGet('mangadex')).source, SECRET);
    const fromMangaDex = await onMangaDex.search(query, filter);
    expect(
      'value' in fromMangaDex &&
        fromMangaDex.value.items.map((item) => [item.rating, item.attribution]),
    ).toEqual([
      [9.71, 'mangadex'],
      [9.69, 'mangadex'],
      [9.67, 'mangadex'],
    ]);

    const onAnotherSource = new MangaLookup(
      new InMemoryMangaSource([record('w1'), record('w2', { coverFile: null })]),
      SECRET,
    );
    const fromAnother = await onAnotherSource.search(query, filter);
    expect(
      'value' in fromAnother &&
        fromAnother.value.items.map((item) => [item.id, item.rating, item.cover === null]),
    ).toEqual([
      ['w1', 8.5, false],
      ['w2', 8.5, true],
    ]);
  });

  it('[DISC-05] a ranking page costs two calls: the list, then the grouped statistics', async () => {
    const listed = [SOLO_LEVELING, '11111111-2222-4333-8444-555555555555'];
    const entity = (id: string) => ({
      id,
      type: 'manga',
      attributes: { title: { en: `Work ${id}` }, contentRating: 'safe', tags: [] },
      relationships: [],
    });
    const { source, urls } = mangaDexTestRig((url) =>
      Promise.resolve(
        jsonReply(
          200,
          url.includes('/statistics/')
            ? { result: 'ok', statistics: { [SOLO_LEVELING]: { rating: { bayesian: 9.714 } } } }
            : { result: 'ok', data: listed.map(entity), limit: 24, offset: 0, total: 2 },
        ),
      ),
    );
    const page = await new MangaLookup(source, SECRET).search(
      { order: 'rating', limit: 24, offset: 0 },
      { allowErotica: false },
    );
    expect('value' in page && page.value.items.map((item) => item.rating)).toEqual([9.71, null]);
    const calls = urls.map((url) => new URL(url));
    expect(calls.map((url) => url.pathname)).toEqual(['/manga', '/statistics/manga']);
    expect(calls[0]?.searchParams.get('order[rating]')).toBe('desc');
    expect(calls[0]?.searchParams.getAll('contentRating[]')).toEqual(['safe', 'suggestive']);
    expect(calls[1]?.searchParams.getAll('manga[]')).toEqual(listed);
  });
});
