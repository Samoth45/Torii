// Manga read models of the catalog (T-306) on an in-memory MangaSource and in-memory `works` rows:
// search block, details page with snapshot refresh, author page.
import {
  MANGA_RANKING_MAX_PAGE,
  catalogSearchQuerySchema,
  err,
  mangaDetailsSchema,
  mangaRankingResponseSchema,
  mangaWorkId,
  ok,
} from '@torii/shared';
import type { CatalogSearchQuery, Result } from '@torii/shared';
import { describe, expect, it } from 'vitest';

import { MangaLookup } from '../../sources/index.js';
import type {
  MangaContentFilter,
  MangaPage,
  MangaPerson,
  MangaRecord,
  MangaSearchQuery,
  MangaSource,
  MangaSourceError,
  MangaTag,
} from '../../sources/index.js';
import { MangaAuthorQuery } from './manga-author.query.js';
import { MangaDetailsQuery } from './manga-details.query.js';
import { MangaRankingQuery } from './manga-ranking.query.js';
import type { MangaSnapshot, MangaWorkRow, MangaWorks } from './manga-works.sql.js';
import { SearchMangaQuery, mangaQueryOf } from './search-manga.query.js';

const SECRET = 'image-proxy-secret-for-tests-0123456789';
const NOW = 1_765_000_000_000;
const AUTHOR = '0190a8b2-7c3e-7f00-8000-0000000000a1';
const ARTIST = '0190a8b2-7c3e-7f00-8000-0000000000a2';
const SOLO = '32d76d19-8a05-4db0-9fc2-e0b0648fe9d0';

const mangaId = (n: number): string => `0190a8b2-7c3e-7f00-8000-${String(n).padStart(12, '0')}`;

const record = (id: string, overrides: Partial<MangaRecord> = {}): MangaRecord => ({
  id,
  defaultTitle: `Work ${id.slice(-4)}`,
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
  coverFile: null,
  ...overrides,
});

const TAGS: MangaTag[] = [
  { id: 'tag-action', name: 'Action', group: 'genre' },
  { id: 'tag-sci-fi', name: 'Sci-Fi', group: 'genre' },
  { id: 'tag-romance', name: 'Romance', group: 'genre' },
];

/** Answers every search with its works, records the queries; `down` makes every call fail. */
class FakeMangaSource implements MangaSource {
  readonly searches: MangaSearchQuery[] = [];
  down = false;
  total: number | undefined;

  constructor(
    private readonly works: readonly MangaRecord[],
    private readonly people: readonly MangaPerson[] = [],
  ) {}

  private answer<T>(value: T): Promise<Result<T, MangaSourceError>> {
    return Promise.resolve(this.down ? err('SOURCE_UNAVAILABLE') : ok(value));
  }

  search(query: MangaSearchQuery, filter: MangaContentFilter) {
    this.searches.push(query);
    const accepted = this.works.filter(
      (work) => work.contentRating !== 'erotica' || filter.allowErotica,
    );
    const page: MangaPage = {
      total: this.total ?? accepted.length,
      items: accepted.slice(query.offset, query.offset + query.limit),
    };
    return this.answer(page);
  }

  findById(id: string, filter: MangaContentFilter) {
    const work = this.works.find((item) => item.id === id);
    const accepted =
      work !== undefined && (work.contentRating !== 'erotica' || filter.allowErotica);
    return this.answer(accepted ? work : null);
  }

  findByIds(ids: readonly string[]) {
    return this.answer(this.works.filter((work) => ids.includes(work.id)));
  }

  findAuthor(id: string) {
    return this.answer(this.people.find((person) => person.id === id) ?? null);
  }

  ratings(ids: readonly string[]) {
    const ratings = new Map<string, number>();
    for (const [index, id] of ids.entries()) if (index % 2 === 0) ratings.set(id, 9 - index / 10);
    return this.answer(ratings);
  }

  tags() {
    return this.answer(TAGS);
  }
}

/** `works` rows and `manga_snapshots` keyed by MangaDex id, in memory. */
class MemoryMangaWorks implements MangaWorks {
  readonly rows = new Map<string, MangaWorkRow>();
  readonly snapshots = new Map<string, MangaSnapshot | null>();

  setRow(mangadexId: string, row: MangaWorkRow): void {
    this.rows.set(mangaWorkId(mangadexId), row);
  }

  rowsOf(workIds: readonly string[]) {
    return Promise.resolve(
      new Map(workIds.flatMap((id) => (this.rows.has(id) ? [[id, this.rows.get(id)!]] : []))),
    );
  }

  refreshSnapshot(snapshot: MangaSnapshot) {
    if (!this.snapshots.has(snapshot.mangadexId)) return Promise.resolve(false);
    this.snapshots.set(snapshot.mangadexId, snapshot);
    return Promise.resolve(true);
  }
}

const searchQuery = (params: Record<string, string | string[]>): CatalogSearchQuery =>
  catalogSearchQuerySchema.parse(params);

const rig = (works: readonly MangaRecord[], people: readonly MangaPerson[] = []) => {
  const source = new FakeMangaSource(works, people);
  const store = new MemoryMangaWorks();
  const lookup = new MangaLookup(source, SECRET);
  return {
    source,
    store,
    search: new SearchMangaQuery(lookup, store, () => NOW),
    details: new MangaDetailsQuery(lookup, store, () => NOW),
    author: new MangaAuthorQuery(lookup, store, () => NOW),
    ranking: new MangaRankingQuery(lookup, store, () => NOW),
  };
};

const SOLO_RECORD = record(SOLO, {
  defaultTitle: 'Na Honjaman Level-Up',
  titles: { 'ko-ro': 'Na Honjaman Level-Up', en: 'Solo Leveling', fr: 'Solo Leveling FR' },
  descriptions: { en: 'Ten years ago…' },
  status: 'completed',
  demographic: 'shounen',
  year: 2018,
  originalLanguage: 'ko',
  chapterCount: 200,
  tags: [TAGS[0]!],
  authors: [{ id: AUTHOR, name: 'Chugong' }],
  artists: [{ id: ARTIST, name: 'Jang Sung-Rak' }],
  officialLinks: [
    { key: 'raw', url: 'https://page.kakao.com/content/50866481' },
    { key: 'bw', url: 'https://bookwalker.jp/series/284416/list' },
  ],
  coverFile: 'e90bdc47-c8b9-4df7-b2c0-17641b645ee1.jpg',
});

describe('GET /manga/:mangadexId', () => {
  it('[CAT-02] manga details show authors linking to their works', async () => {
    const { details } = rig([SOLO_RECORD]);
    const found = await details.execute(SOLO, { erotica: false });
    if (!('value' in found)) throw new Error('details expected');
    expect(mangaDetailsSchema.parse(found.value)).toEqual(found.value);
    expect(found.value).toMatchObject({
      id: mangaWorkId(SOLO),
      mediaType: 'manga',
      mangadexId: SOLO,
      defaultTitle: 'Na Honjaman Level-Up',
      titles: { en: 'Solo Leveling', fr: 'Solo Leveling FR' },
      descriptions: { en: 'Ten years ago…' },
      status: 'completed',
      demographic: 'shounen',
      year: 2018,
      tags: ['action'],
      total: 200,
      // Our ratings fake rates the first work of a group 9.
      rating: 9,
      state: 'active',
      updatedAt: NOW,
      attribution: 'mangadex',
    });
    // Each person carries the MangaDex id of their author page (CAT-05).
    expect(found.value.authors).toEqual([{ id: AUTHOR, name: 'Chugong' }]);
    expect(found.value.artists).toEqual([{ id: ARTIST, name: 'Jang Sung-Rak' }]);
    // The cover goes through the signed relay route only (D-45).
    expect(found.value.imageUrl).toMatch(/^\/img\/md\/[\w-]{22}\/32d76d19-.*\.256\.jpg$/);
    expect(found.value.largeImageUrl).toMatch(/\.512\.jpg$/);
  });

  it('[DISC-02] exclude-only tags never show on manga pages or cards', async () => {
    const tagged = {
      ...SOLO_RECORD,
      tags: [
        TAGS[0]!,
        { id: 'tag-loli', name: 'Loli', group: 'theme' },
        { id: 'tag-shota', name: 'Shota', group: 'theme' },
      ],
    };
    const { details, search } = rig([tagged]);
    const found = await details.execute(SOLO, { erotica: false });
    if (!('value' in found)) throw new Error('details expected');
    expect(found.value.tags).toEqual(['action']);
    const block = await search.execute(searchQuery({ q: 'solo' }));
    expect(block.results.map((work) => work.tags)).toEqual([['action']]);
  });

  it('[CAT-02] no chapter or scanlation data is exposed', async () => {
    const { details } = rig([SOLO_RECORD]);
    const found = await details.execute(SOLO, { erotica: false });
    if (!('value' in found)) throw new Error('details expected');
    const text = JSON.stringify(found.value).toLowerCase();
    for (const word of ['chapter', 'scanlation', 'group', 'mangadex.org', 'uploads.'])
      expect(text).not.toContain(word);
    // Only the total of a completed work tells anything about chapters.
    expect(Object.keys(found.value).sort()).toEqual(
      [
        'id',
        'mediaType',
        'defaultTitle',
        'titles',
        'imageUrl',
        'total',
        'year',
        'mangadexId',
        'tags',
        'contentRating',
        'state',
        'updatedAt',
        'descriptions',
        'status',
        'demographic',
        'originalLanguage',
        'largeImageUrl',
        'authors',
        'artists',
        'rating',
        'officialLinks',
        'attribution',
      ].sort(),
    );
  });

  it('[DISPO-03] only official links are listed', async () => {
    const { details } = rig([SOLO_RECORD]);
    const found = await details.execute(SOLO, { erotica: false });
    expect('value' in found && found.value.officialLinks).toEqual([
      { key: 'raw', url: 'https://page.kakao.com/content/50866481', domain: 'page.kakao.com' },
      {
        key: 'bw',
        url: 'https://bookwalker.jp/series/284416/list',
        domain: 'bookwalker.jp',
      },
    ]);
  });

  it('[CAT-02] unknown, excluded or hidden erotic works answer WORK_NOT_FOUND', async () => {
    const erotic = mangaId(9);
    const { details, store } = rig([SOLO_RECORD, record(erotic, { contentRating: 'erotica' })]);
    expect(await details.execute(mangaId(1), { erotica: false })).toEqual(err('WORK_NOT_FOUND'));
    expect(await details.execute(erotic, { erotica: false })).toEqual(err('WORK_NOT_FOUND'));
    expect('value' in (await details.execute(erotic, { erotica: true }))).toBe(true);
    store.setRow(SOLO, { state: 'excluded', updatedAt: 1 });
    expect(await details.execute(SOLO, { erotica: false })).toEqual(err('WORK_NOT_FOUND'));
  });

  it('[CAT-02] our decisions on a referenced manga come with its details', async () => {
    const { details, store } = rig([SOLO_RECORD]);
    store.setRow(SOLO, { state: 'retired', updatedAt: 42 });
    expect(await details.execute(SOLO.toUpperCase(), { erotica: false })).toMatchObject({
      value: { state: 'retired', updatedAt: 42, mangadexId: SOLO },
    });
  });

  it('[NFR-RES-02] source down without cache answers SOURCE_UNAVAILABLE', async () => {
    const { details, source } = rig([SOLO_RECORD]);
    source.down = true;
    expect(await details.execute(SOLO, { erotica: false })).toEqual(err('SOURCE_UNAVAILABLE'));
  });

  it('[SRC-03] details refresh an existing snapshot and never create one', async () => {
    const other = mangaId(2);
    const { details, store } = rig([SOLO_RECORD, record(other)]);
    store.snapshots.set(SOLO, null);

    await details.execute(SOLO, { erotica: false });
    await details.execute(other, { erotica: false });

    expect(store.snapshots.get(SOLO)).toEqual({
      mangadexId: SOLO,
      defaultTitle: 'Na Honjaman Level-Up',
      titles: { en: 'Solo Leveling', fr: 'Solo Leveling FR' },
      // A file name, never a URL (D-45).
      coverFile: 'e90bdc47-c8b9-4df7-b2c0-17641b645ee1.jpg',
      tags: ['tag-action'],
      chapterCount: 200,
      status: 'completed',
      demographic: 'shounen',
      year: 2018,
      mangadexRating: 9,
    });
    expect(store.snapshots.has(other)).toBe(false);
  });
});

describe('GET /catalog/search, manga block', () => {
  it('[DISC-01] a title search asks MangaDex by relevance and gives manga summaries', async () => {
    const { search, source } = rig([SOLO_RECORD]);
    const block = await search.execute(searchQuery({ q: 'solo leveling' }));
    expect(source.searches[0]).toMatchObject({ title: 'solo leveling', order: 'relevance' });
    expect(block).toEqual({
      results: [
        {
          id: mangaWorkId(SOLO),
          mediaType: 'manga',
          defaultTitle: 'Na Honjaman Level-Up',
          titles: { en: 'Solo Leveling', fr: 'Solo Leveling FR' },
          imageUrl: expect.stringMatching(/^\/img\/md\//) as string,
          total: 200,
          year: 2018,
          mangadexId: SOLO,
          tags: ['action'],
          contentRating: 'safe',
          state: 'active',
          updatedAt: NOW,
        },
      ],
      hasMore: false,
    });
  });

  it('[DISC-02] each search order maps to a MangaDex order', () => {
    const orders = (['relevance', 'score', 'year', 'title'] as const).map(
      (sort) => mangaQueryOf(searchQuery({ q: 'x', sort }), new Map())?.order,
    );
    expect(orders).toEqual(['relevance', 'rating', 'year', 'title']);
  });

  it('[DISC-02] statuses map to MangaDex, those without equivalent empty the manga block', async () => {
    const statuses = (status: string) =>
      mangaQueryOf(searchQuery({ status }), new Map())?.statuses ?? null;
    expect(statuses('finished')).toEqual(['completed']);
    expect(statuses('ongoing')).toEqual(['ongoing']);
    expect(statuses('upcoming')).toBeNull();
    expect(statuses('unknown')).toBeNull();

    const { search, source } = rig([SOLO_RECORD]);
    expect(await search.execute(searchQuery({ status: 'upcoming' }))).toEqual({
      results: [],
      hasMore: false,
    });
    expect(source.searches).toEqual([]);
  });

  it('[DISC-02] tags match MangaDex tags by name: unknown included tag empties, unknown excluded tag is ignored', async () => {
    const { search, source } = rig([SOLO_RECORD]);
    await search.execute(
      searchQuery({ genres: ['ACTION', 'sci-fi'], exclude: ['Romance', 'no such tag'] }),
    );
    expect(source.searches[0]).toMatchObject({
      includedTags: ['tag-action', 'tag-sci-fi'],
      excludedTags: ['tag-romance'],
    });

    const unknown = await search.execute(searchQuery({ genres: ['action', 'no such tag'] }));
    expect(unknown).toEqual({ results: [], hasMore: false });
    expect(source.searches).toHaveLength(1);
  });

  it('[DISC-02] anime filters have no effect on the manga block, demographic and year apply', () => {
    const plain = mangaQueryOf(searchQuery({ q: 'x' }), new Map());
    const withAnimeFilters = mangaQueryOf(
      searchQuery({ q: 'x', format: 'movie', season: 'fall', studio: 'Sunrise' }),
      new Map(),
    );
    expect(withAnimeFilters).toEqual(plain);
    expect(
      mangaQueryOf(searchQuery({ demographic: 'seinen', year: '2018' }), new Map()),
    ).toMatchObject({ demographic: 'seinen', year: 2018 });
  });

  it('[DISC-02] pages of 24 within the first 10 000 MangaDex works', async () => {
    const works = Array.from({ length: 30 }, (_, index) => record(mangaId(index + 1)));
    const { search, source } = rig(works);
    const first = await search.execute(searchQuery({}));
    const second = await search.execute(searchQuery({ page: '2' }));
    expect(first.results).toHaveLength(24);
    expect(first.hasMore).toBe(true);
    expect(second.results).toHaveLength(6);
    expect(second.hasMore).toBe(false);
    expect(source.searches.map(({ offset, limit }) => [offset, limit])).toEqual([
      [0, 24],
      [24, 24],
    ]);
    source.total = 50_000;
    expect((await search.execute(searchQuery({ page: '100' }))).hasMore).toBe(true);
    expect(mangaQueryOf(searchQuery({ page: '100' }), new Map())?.offset).toBe(2376);
  });

  it('[DISC-07] excluded manga never show and erotica needs erotica=1', async () => {
    const erotic = mangaId(2);
    const { search, store } = rig([SOLO_RECORD, record(erotic, { contentRating: 'erotica' })]);
    store.setRow(SOLO, { state: 'excluded', updatedAt: 1 });
    expect((await search.execute(searchQuery({}))).results).toEqual([]);
    expect(
      (await search.execute(searchQuery({ erotica: '1' }))).results.map((work) => work.mangadexId),
    ).toEqual([erotic]);
  });

  it('[NFR-RES-01] MangaDex down empties the manga block with SOURCE_UNAVAILABLE', async () => {
    const { search, source } = rig([SOLO_RECORD]);
    source.down = true;
    expect(await search.execute(searchQuery({ q: 'solo' }))).toEqual({
      results: [],
      hasMore: false,
      error: 'SOURCE_UNAVAILABLE',
    });
    expect(await search.execute(searchQuery({ genres: 'action' }))).toEqual({
      results: [],
      hasMore: false,
      error: 'SOURCE_UNAVAILABLE',
    });
  });
});

describe('GET /manga/rankings', () => {
  const works = Array.from({ length: 30 }, (_, index) => record(mangaId(index + 1)));

  it('[DISC-05] manga ranking credits MangaDex and gives its rating in its order', async () => {
    const { ranking, source } = rig(works);
    const first = await ranking.execute({ page: 1, erotica: false });
    if (!('value' in first)) throw new Error('ranking expected');
    expect(mangaRankingResponseSchema.parse(first.value)).toEqual(first.value);
    expect(source.searches).toEqual([{ order: 'rating', limit: 24, offset: 0 }]);
    expect(first.value.source).toBe('mangadex');
    expect(first.value.hasMore).toBe(true);
    // Even places of the group have a rating in the fake, the others none: omitted.
    expect(
      first.value.results.slice(0, 3).map((work) => [work.mangadexId, work.rank, work.rating]),
    ).toEqual([
      [mangaId(1), 1, 9],
      [mangaId(2), 2, undefined],
      [mangaId(3), 3, 8.8],
    ]);

    const second = await ranking.execute({ page: 2, erotica: false });
    expect('value' in second && second.value.results.map((work) => work.rank)).toEqual([
      25, 26, 27, 28, 29, 30,
    ]);
    expect('value' in second && second.value.hasMore).toBe(false);
  });

  it('[DISC-05] the ranking stops at the first 10 000 works of MangaDex', async () => {
    const { ranking, source } = rig(works);
    source.total = 86_544;
    const hasMore = async (page: number) => {
      const read = await ranking.execute({ page, erotica: false });
      return 'value' in read && read.value.hasMore;
    };
    expect(await hasMore(MANGA_RANKING_MAX_PAGE - 1)).toBe(true);
    expect(await hasMore(MANGA_RANKING_MAX_PAGE)).toBe(false);
    expect(source.searches.at(-1)?.offset).toBeLessThan(10_000);
  });

  it('[DISC-06] most followed manga come in the MangaDex follow order, without the count', async () => {
    const { ranking, source } = rig(works);
    const page = await ranking.execute({ page: 1, erotica: false }, 'followedCount');
    expect(source.searches[0]?.order).toBe('followedCount');
    if (!('value' in page)) throw new Error('page expected');
    expect(page.value.source).toBe('mangadex');
    expect(Object.keys(page.value.results[0] ?? {})).not.toContain('follows');
  });

  it('[DISC-07] excluded manga leave the ranking and erotica needs erotica=1', async () => {
    const { ranking, store } = rig([
      record(mangaId(1)),
      record(mangaId(2)),
      record(mangaId(3), { contentRating: 'erotica' }),
    ]);
    store.setRow(mangaId(1), { state: 'excluded', updatedAt: 1 });
    const ids = async (erotica: boolean) => {
      const read = await ranking.execute({ page: 1, erotica });
      return 'value' in read && read.value.results.map((work) => [work.mangadexId, work.rank]);
    };
    expect(await ids(false)).toEqual([[mangaId(2), 2]]);
    expect(await ids(true)).toEqual([
      [mangaId(2), 2],
      [mangaId(3), 3],
    ]);
  });

  it('[NFR-RES-02] MangaDex down without cache answers SOURCE_UNAVAILABLE', async () => {
    const { ranking, source } = rig(works);
    source.down = true;
    expect(await ranking.execute({ page: 1, erotica: false })).toEqual(err('SOURCE_UNAVAILABLE'));
  });
});

describe('GET /manga/authors/:mangadexAuthorId', () => {
  const PERSON = { id: AUTHOR, name: 'Chugong' };
  const asAuthor = [PERSON];
  const asArtist = [{ id: AUTHOR, name: 'Chugong' }];
  const works = [
    record(mangaId(1), { year: 2018, authors: asAuthor }),
    record(mangaId(2), { year: 2020, authors: asAuthor, artists: asArtist }),
    record(mangaId(3), { year: null, artists: asArtist }),
    record(mangaId(4), { year: 2018, authors: asAuthor }),
    // Returned by the source without the person: not theirs.
    record(mangaId(5), { year: 2021, authors: [{ id: ARTIST, name: 'Other' }] }),
  ];

  it("[CAT-05] author endpoint lists the author's manga", async () => {
    const { author, source } = rig(works, [PERSON]);
    const page = await author.execute(AUTHOR, { sort: 'year', page: 1, erotica: false });
    if (!('value' in page)) throw new Error('author page expected');
    expect(source.searches[0]).toMatchObject({ authorOrArtist: AUTHOR, limit: 100, offset: 0 });
    expect(page.value.author).toEqual(PERSON);
    expect(page.value.page).toBe(1);
    expect(page.value.hasMore).toBe(false);
    // Year descending, unknown last, ties by MangaDex id; each work with the person's roles.
    expect(page.value.results.map((work) => [work.mangadexId, work.roles])).toEqual([
      [mangaId(2), ['author', 'artist']],
      [mangaId(1), ['author']],
      [mangaId(4), ['author']],
      [mangaId(3), ['artist']],
    ]);
    expect(page.value.results[0]).toMatchObject({
      id: mangaWorkId(mangaId(2)),
      mediaType: 'manga',
      year: 2020,
    });
  });

  it('[CAT-05] author works sort by rating on demand, unknown ratings last', async () => {
    const { author } = rig(works, [PERSON]);
    const page = await author.execute(AUTHOR, { sort: 'rating', page: 1, erotica: false });
    // The ratings fake rates works 1 and 3 of the group (indexes 0 and 2): 9 and 8.8.
    expect('value' in page && page.value.results.map((work) => work.mangadexId)).toEqual([
      mangaId(1),
      mangaId(3),
      mangaId(2),
      mangaId(4),
    ]);
  });

  it('[CAT-05] author pages hold 24 works without overlap', async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      record(mangaId(index + 1), { year: 2000 + (index % 3), authors: asAuthor }),
    );
    const { author } = rig(many, [PERSON]);
    const first = await author.execute(AUTHOR, { sort: 'year', page: 1, erotica: false });
    const second = await author.execute(AUTHOR, { sort: 'year', page: 2, erotica: false });
    if (!('value' in first) || !('value' in second)) throw new Error('pages expected');
    expect(first.value.results).toHaveLength(24);
    expect(first.value.hasMore).toBe(true);
    expect(second.value.results).toHaveLength(6);
    expect(second.value.hasMore).toBe(false);
    const seen = [...first.value.results, ...second.value.results].map((work) => work.id);
    expect(new Set(seen).size).toBe(30);
  });

  it('[CAT-05] an unknown author answers AUTHOR_NOT_FOUND', async () => {
    const { author } = rig(works, [PERSON]);
    expect(await author.execute(ARTIST, { sort: 'year', page: 1, erotica: false })).toEqual(
      err('AUTHOR_NOT_FOUND'),
    );
  });

  it('[DISC-07] author pages hide excluded works and erotica without erotica=1', async () => {
    const { author, store } = rig(
      [...works.slice(0, 2), record(mangaId(6), { contentRating: 'erotica', authors: asAuthor })],
      [PERSON],
    );
    store.setRow(mangaId(1), { state: 'excluded', updatedAt: 1 });
    const hidden = await author.execute(AUTHOR, { sort: 'year', page: 1, erotica: false });
    expect('value' in hidden && hidden.value.results.map((work) => work.mangadexId)).toEqual([
      mangaId(2),
    ]);
    const shown = await author.execute(AUTHOR, { sort: 'year', page: 1, erotica: true });
    expect('value' in shown && shown.value.results.map((work) => work.mangadexId)).toEqual([
      mangaId(2),
      mangaId(6),
    ]);
  });
});
