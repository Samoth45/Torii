import { describe, expect, it } from 'vitest';

import type { TmdbCandidate } from './ports/tmdb-source.js';
import { acceptsCandidate, isOneOff, normalizeTitle, searchKinds } from './tmdb-match.js';
import type { MatchedWork } from './tmdb-match.js';

const usagiDrop: MatchedWork = {
  title: 'Usagi Drop',
  synonyms: ['Bunny Drop', 'うさぎドロップ'],
  year: 2011,
  type: 'TV',
  episodes: 11,
};

const candidate = (overrides: Partial<TmdbCandidate> = {}): TmdbCandidate => ({
  kind: 'tv',
  id: 45213,
  names: ['Bunny Drop', 'うさぎドロップ'],
  year: 2011,
  originalLanguage: 'ja',
  ...overrides,
});

describe('anime → TMDB acceptance rule (V-03 § 7.3)', () => {
  it('[D-41] names are compared without accents, case, spaces nor punctuation', () => {
    expect(normalizeTitle('K-ON! The Movie')).toBe('konthemovie');
    expect(normalizeTitle('Pokémon: Mewtwo')).toBe('pokemonmewtwo');
    expect(normalizeTitle('うさぎドロップ')).toBe('');
  });

  it('[D-41] a candidate needs a matching name, a year within one, and Japanese origin', () => {
    expect(acceptsCandidate(usagiDrop, candidate())).toBe(true);
    expect(acceptsCandidate(usagiDrop, candidate({ year: 2012 }))).toBe(true);
    expect(acceptsCandidate(usagiDrop, candidate({ year: 2013 }))).toBe(false);
    expect(acceptsCandidate(usagiDrop, candidate({ originalLanguage: 'en' }))).toBe(false);
    expect(acceptsCandidate(usagiDrop, candidate({ names: ['Usagi Drop Live Action'] }))).toBe(
      false,
    );
    expect(acceptsCandidate({ ...usagiDrop, year: null }, candidate())).toBe(false);
  });

  it('[D-41] a Japanese name left empty by the normalization never matches', () => {
    const japaneseOnly = { ...usagiDrop, title: 'うさぎドロップ', synonyms: [] };
    expect(acceptsCandidate(japaneseOnly, candidate({ names: ['ドロップ'] }))).toBe(false);
  });

  it('[DISPO-01] search rejects a movie candidate for a TV work', () => {
    expect(searchKinds(usagiDrop)).toEqual(['tv']);
    expect(searchKinds({ ...usagiDrop, type: 'MOVIE' })).toEqual(['movie', 'tv']);
    expect(searchKinds({ ...usagiDrop, type: 'OVA' })).toEqual(['tv', 'movie']);
  });

  it('[D-41] films and one-episode specials are one-offs', () => {
    expect(isOneOff({ ...usagiDrop, type: 'MOVIE' })).toBe(true);
    expect(isOneOff({ ...usagiDrop, type: 'SPECIAL', episodes: 1 })).toBe(true);
    expect(isOneOff({ ...usagiDrop, type: 'SPECIAL', episodes: 3 })).toBe(false);
    expect(isOneOff(usagiDrop)).toBe(false);
  });
});
