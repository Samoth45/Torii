// Sections of the season page (DISC-03, T-312): one per format, TV series first. Works without a
// known format come last, together. The API order is kept inside a section; empty ones are left out.
import type { AnimeFormat } from '@torii/shared';

const FORMAT_ORDER = [
  'tv',
  'movie',
  'ona',
  'ova',
  'special',
  'unknown',
] as const satisfies readonly AnimeFormat[];

export type FormatGroup<T> = { readonly format: AnimeFormat; readonly works: readonly T[] };

export const groupByFormat = <T extends { readonly format?: AnimeFormat | undefined }>(
  works: readonly T[],
): FormatGroup<T>[] =>
  FORMAT_ORDER.map((format) => ({
    format,
    works: works.filter((work) => (work.format ?? 'unknown') === format),
  })).filter((group) => group.works.length > 0);
