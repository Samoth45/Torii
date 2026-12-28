import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { animeDetailsFixture } from './anime-details.fixtures';
import { parseDiscoverParams } from '../discover/discover-params';
import {
  catalogApiHeaders,
  getAnimeDetails,
  getAnimeRanking,
  getAnimeSeason,
  getMangaDetails,
  getMangaRanking,
  getPopularAnime,
  getPopularManga,
  getTagGroups,
  searchCatalog,
} from './catalog-api';
import { mangaDetailsFixture } from './manga-details.fixtures';

vi.mock('server-only', () => ({}));

const ID = animeDetailsFixture.id;
const SECRET = 'test-proxy-secret-0123456789abcdef0123';

const fetchMock = vi.fn<typeof fetch>();

const sentRequest = () => {
  const [input, init] = fetchMock.mock.calls[0] ?? [];
  return {
    url: input instanceof Request ? input.url : String(input),
    headers: new Headers(init?.headers),
    init,
  };
};

beforeEach(() => {
  vi.stubEnv('APP_ENV', 'ci');
  vi.stubEnv('API_ORIGIN', 'http://api.test:4000');
  vi.stubEnv('PROXY_SECRET', SECRET);
  vi.stubEnv('IMAGE_PROXY_SECRET', 'test-image-secret-0123456789abcdef0123');
  vi.stubEnv('VERCEL_PROTECTION_BYPASS', '');
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('catalog API client of the server', () => {
  it('[D-53] sends the proxy secret, no cookie and no visitor ip for a catalog read', async () => {
    fetchMock.mockResolvedValue(Response.json(animeDetailsFixture));

    const result = await getAnimeDetails(ID);

    expect(result).toEqual({ ok: true, value: animeDetailsFixture });
    const { url, headers, init } = sentRequest();
    expect(url).toBe(`http://api.test:4000/api/anime/${ID}`);
    expect(headers.get('x-proxy-secret')).toBe(SECRET);
    expect(headers.has('cookie')).toBe(false);
    expect(headers.has('x-client-ip')).toBe(false);
    expect(headers.has('x-forwarded-for')).toBe(false);
    expect(headers.has('x-vercel-protection-bypass')).toBe(false);
    expect(init?.next).toEqual({ revalidate: 300 });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('[D-53] adds the protection bypass on staging and previews (D-28)', () => {
    const headers = catalogApiHeaders({
      APP_ENV: 'staging',
      API_ORIGIN: 'https://api.example',
      PROXY_SECRET: SECRET,
      IMAGE_PROXY_SECRET: SECRET,
      VERCEL_PROTECTION_BYPASS: 'bypass-token',
    });
    expect(headers.get('x-vercel-protection-bypass')).toBe('bypass-token');
    expect([...headers.keys()].sort()).toEqual([
      'accept',
      'x-proxy-secret',
      'x-vercel-protection-bypass',
    ]);
  });

  it('[D-53] a 404 of the API reads as an unknown work', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 }));
    await expect(getAnimeDetails(ID)).resolves.toEqual({ ok: false, error: 'WORK_NOT_FOUND' });
  });

  it('[D-53] an id that is not a UUID is unknown without calling the API', async () => {
    await expect(getAnimeDetails('not-a-uuid')).resolves.toEqual({
      ok: false,
      error: 'WORK_NOT_FOUND',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('[D-53] API down, error or answer of the wrong shape is an internal error', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'INTERNAL_ERROR' }, { status: 503 }));
    fetchMock.mockResolvedValueOnce(Response.json({ id: ID }));
    for (let call = 0; call < 3; call += 1) {
      await expect(getAnimeDetails(ID)).resolves.toEqual({ ok: false, error: 'INTERNAL_ERROR' });
    }
  });
});

describe('catalog API client of the server, manga', () => {
  const MANGADEX_ID = mangaDetailsFixture.mangadexId;

  it('[D-53] reads the manga details by MangaDex id with the proxy secret', async () => {
    fetchMock.mockResolvedValue(Response.json(mangaDetailsFixture));

    await expect(getMangaDetails(MANGADEX_ID)).resolves.toEqual({
      ok: true,
      value: mangaDetailsFixture,
    });
    const { url, headers } = sentRequest();
    expect(url).toBe(`http://api.test:4000/api/manga/${MANGADEX_ID}`);
    expect(headers.get('x-proxy-secret')).toBe(SECRET);
    expect(headers.has('cookie')).toBe(false);
  });

  it('[D-53] unknown or malformed manga id reads as an unknown work', async () => {
    await expect(getMangaDetails('not-a-uuid')).resolves.toEqual({
      ok: false,
      error: 'WORK_NOT_FOUND',
    });
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValue(Response.json({ error: 'WORK_NOT_FOUND' }, { status: 404 }));
    await expect(getMangaDetails(MANGADEX_ID)).resolves.toEqual({
      ok: false,
      error: 'WORK_NOT_FOUND',
    });
  });

  it('[D-53] MangaDex unavailable reads as an error, not as an unknown work', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'SOURCE_UNAVAILABLE' }, { status: 503 }));
    await expect(getMangaDetails(MANGADEX_ID)).resolves.toEqual({
      ok: false,
      error: 'INTERNAL_ERROR',
    });
  });
});

describe('catalog API client of the server, search and tags', () => {
  const SEARCH = { page: 1, anime: { results: [], hasMore: false }, manga: null };

  it('[DISC-02] the search reads the API with the state of the URL, never cached by Next', async () => {
    fetchMock.mockResolvedValue(Response.json(SEARCH));
    const state = { ...parseDiscoverParams({}), q: 'frieren', type: 'anime' as const };

    await expect(searchCatalog(state)).resolves.toEqual({ ok: true, value: SEARCH });
    const { url, headers, init } = sentRequest();
    expect(url).toBe('http://api.test:4000/api/catalog/search?q=frieren&type=anime');
    expect(headers.get('x-proxy-secret')).toBe(SECRET);
    expect(headers.has('cookie')).toBe(false);
    // A degraded answer (MangaDex down) is `no-store`: it must not stay in the Next cache.
    expect(init?.cache).toBe('no-store');
  });

  it('[D-53] a search that fails or answers out of shape is an internal error', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'VALIDATION_FAILED' }, { status: 400 }));
    fetchMock.mockResolvedValueOnce(Response.json({ page: 1 }));
    for (let call = 0; call < 2; call += 1) {
      await expect(searchCatalog(parseDiscoverParams({}))).resolves.toEqual({
        ok: false,
        error: 'INTERNAL_ERROR',
      });
    }
  });

  it('[CAT-06] tag groups are read per source, a failure is an error the page can skip', async () => {
    const groups = [
      {
        key: 'comedy',
        category: 'genre',
        labelFr: 'Comédie',
        labelEn: 'Comedy',
        tags: ['comedy'],
        excludeOnly: false,
      },
    ];
    fetchMock.mockResolvedValueOnce(Response.json({ source: 'anime_dataset', groups }));
    await expect(getTagGroups('anime_dataset')).resolves.toEqual({ ok: true, value: groups });
    expect(sentRequest().url).toBe('http://api.test:4000/api/tags?source=anime_dataset');
    expect(sentRequest().init?.next).toEqual({ revalidate: 300 });

    fetchMock.mockResolvedValueOnce(
      Response.json({ error: 'SOURCE_UNAVAILABLE' }, { status: 503 }),
    );
    await expect(getTagGroups('mangadex')).resolves.toEqual({ ok: false, error: 'INTERNAL_ERROR' });
  });
});

describe('catalog API client of the server, seasons, rankings and popular', () => {
  it('[D-53] each view reads its own route, revalidated like the API', async () => {
    const page = { page: 1, results: [], hasMore: false };
    const views = [
      {
        path: '/api/anime/seasons/2026/fall',
        body: [],
        call: () => getAnimeSeason({ year: 2026, season: 'fall' }),
      },
      {
        path: '/api/anime/rankings?format=movie',
        body: { source: 'anime_dataset', ...page },
        call: () => getAnimeRanking({ format: 'movie', year: undefined }),
      },
      {
        path: '/api/manga/rankings',
        body: { source: 'mangadex', ...page },
        call: getMangaRanking,
      },
      {
        path: '/api/popular?type=anime',
        body: { type: 'anime', source: 'anime_dataset', seasons: [], results: [] },
        call: getPopularAnime,
      },
      {
        path: '/api/popular?type=manga',
        body: { type: 'manga', source: 'mangadex', results: [] },
        call: getPopularManga,
      },
    ];
    for (const view of views) {
      fetchMock.mockReset();
      fetchMock.mockResolvedValueOnce(Response.json(view.body));
      await expect(view.call()).resolves.toEqual({ ok: true, value: view.body });
      expect(sentRequest().url).toBe(`http://api.test:4000${view.path}`);
      expect(sentRequest().init?.next).toEqual({ revalidate: 300 });
      // MangaDex down, or the API: an error of this view.
      fetchMock.mockResolvedValueOnce(
        Response.json({ error: { code: 'SOURCE_UNAVAILABLE' } }, { status: 503 }),
      );
      await expect(view.call()).resolves.toEqual({ ok: false, error: 'INTERNAL_ERROR' });
    }
  });
});
