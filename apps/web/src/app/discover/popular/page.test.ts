import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPopularAnime, getPopularManga } from '../../../features/catalog/catalog-api';
import PopularPage from './page';

vi.mock('../../../features/catalog/catalog-api', () => ({
  getPopularAnime: vi.fn(),
  getPopularManga: vi.fn(),
}));
vi.mock('../../../features/discover/popular-view', () => ({ PopularView: vi.fn() }));

const DOWN = { ok: false, error: 'INTERNAL_ERROR' } as const;
const anime = { type: 'anime', source: 'anime_dataset', seasons: [], results: [] } as const;
const manga = { type: 'manga', source: 'mangadex', results: [] } as const;

describe('popular page', () => {
  beforeEach(() => {
    vi.mocked(getPopularAnime).mockResolvedValue({
      ok: true,
      value: { ...anime, seasons: [], results: [] },
    });
    vi.mocked(getPopularManga).mockResolvedValue({ ok: true, value: { ...manga, results: [] } });
  });

  it('[NFR-RES-01] a source down leaves the other block', async () => {
    vi.mocked(getPopularManga).mockResolvedValue(DOWN);
    expect((await PopularPage()).props).toEqual({ anime, manga: null });
    vi.mocked(getPopularManga).mockResolvedValue({ ok: true, value: { ...manga, results: [] } });
    vi.mocked(getPopularAnime).mockResolvedValue(DOWN);
    expect((await PopularPage()).props).toEqual({ anime: null, manga });
  });

  it('[UI-11] both sources down show the error state', async () => {
    vi.mocked(getPopularAnime).mockResolvedValue(DOWN);
    vi.mocked(getPopularManga).mockResolvedValue(DOWN);
    await expect(PopularPage()).rejects.toThrow('INTERNAL_ERROR');
  });
});
