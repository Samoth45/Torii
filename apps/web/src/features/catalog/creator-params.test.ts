import { describe, expect, it } from 'vitest';

import { studioHref } from '../navigation/routes';
import {
  authorApiPath,
  authorPageHref,
  parseAuthorSort,
  parseStudioSort,
  studioApiPath,
  studioPageHref,
  studioSlugOf,
} from './creator-params';

describe('studio and author pages', () => {
  it('[CAT-05] studio slug survives a space, a slash, an apostrophe and an accent', () => {
    for (const slug of ['wit studio', 'd/visual', "brain's base", 'é 100% #1?', 'スタジオ']) {
      const segment = studioHref(slug).slice('/studios/'.length);
      expect(segment).not.toMatch(/[/?# ]/);
      expect(studioSlugOf(segment)).toBe(slug);
      expect(studioApiPath(slug, 'year')).toBe(`/api/studios/${segment}`);
    }
  });

  it('[CAT-05] a parameter that is not a slug is an unknown studio', () => {
    expect(studioSlugOf('100%')).toBeNull();
    expect(studioSlugOf('%20')).toBeNull();
    expect(studioSlugOf('a'.repeat(201))).toBeNull();
  });

  it('[CAT-05] the order lives in the URL, year by default', () => {
    expect(parseStudioSort({})).toBe('year');
    expect(parseStudioSort({ sort: 'score' })).toBe('score');
    expect(parseStudioSort({ sort: 'rating' })).toBe('year');
    expect(parseAuthorSort({ sort: ['rating', 'year'] })).toBe('rating');
    expect(studioPageHref('mappa', 'year')).toBe('/studios/mappa');
    expect(studioPageHref('mappa', 'score')).toBe('/studios/mappa?sort=score');
    expect(authorPageHref('id', 'rating')).toBe('/authors/id?sort=rating');
    expect(studioApiPath('mappa', 'score', 2)).toBe('/api/studios/mappa?sort=score&page=2');
    expect(authorApiPath('id', 'year', 3)).toBe('/api/manga/authors/id?page=3');
  });
});
