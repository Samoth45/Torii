// Facts of the anime page (CAT-01): the dataset fields that exist, in display order. A missing
// field, an empty list or an `unknown` value of the dataset is left out, never shown as « null » or
// as an empty line (CA1). The page translates and formats each fact.
import type { AnimeDetails, AnimeFormat, AnimeStatus, Season, Studio } from '@torii/shared';

export type AnimeFact =
  | { readonly key: 'format'; readonly format: Exclude<AnimeFormat, 'unknown'> }
  | { readonly key: 'episodes'; readonly count: number }
  | { readonly key: 'duration'; readonly minutes: number }
  | { readonly key: 'status'; readonly status: Exclude<AnimeStatus, 'unknown'> }
  | { readonly key: 'season'; readonly season?: Season; readonly year: number }
  | { readonly key: 'studios'; readonly studios: readonly Studio[] }
  | { readonly key: 'producers'; readonly names: readonly string[] }
  | { readonly key: 'score'; readonly score: number };

export const animeFacts = (details: AnimeDetails): AnimeFact[] => {
  const facts: AnimeFact[] = [];
  if (details.format !== undefined && details.format !== 'unknown') {
    facts.push({ key: 'format', format: details.format });
  }
  if (details.total !== undefined) facts.push({ key: 'episodes', count: details.total });
  if (details.durationSeconds !== undefined) {
    facts.push({ key: 'duration', minutes: Math.max(1, Math.round(details.durationSeconds / 60)) });
  }
  if (details.status !== undefined && details.status !== 'unknown') {
    facts.push({ key: 'status', status: details.status });
  }
  if (details.year !== undefined) {
    facts.push(
      details.season === undefined
        ? { key: 'season', year: details.year }
        : { key: 'season', season: details.season, year: details.year },
    );
  }
  if (details.studios.length > 0) facts.push({ key: 'studios', studios: details.studios });
  if (details.producers.length > 0) facts.push({ key: 'producers', names: details.producers });
  if (details.score !== undefined) facts.push({ key: 'score', score: details.score });
  return facts;
};
