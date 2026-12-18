// Enrichment of the anime page (ADR-014, specs 4.3), loaded by the browser after the page: titles,
// synopsis, banner, typed relations, people and « Où regarder » for the country in use. Through the
// `/api` proxy (D-02). Every failure (source down, offline, wrong shape) leaves the blocks out: the
// page keeps working on the dataset alone (CAT-01 CA2, specs 7.3).
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { animeEnrichmentSchema } from '@torii/shared';
import type { AnimeEnrichment, InterfaceLocale } from '@torii/shared';

export const enrichmentUrl = (
  id: string,
  locale: InterfaceLocale,
  country: string | null,
): string => {
  const query = new URLSearchParams({ locale });
  if (country !== null) query.set('country', country);
  return `/api/anime/${id}/enrichment?${query.toString()}`;
};

const fetchEnrichment = async (url: string, signal: AbortSignal): Promise<AnimeEnrichment> => {
  const response = await fetch(url, { signal, headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`enrichment ${String(response.status)}`);
  return animeEnrichmentSchema.parse(await response.json());
};

/**
 * `country`: `undefined` while the browser is not read yet (nothing is fetched), `null` when no
 * country is known (the API answers `country_required`). Changing the country keeps the blocks
 * shown until the new answer arrives.
 */
export const useAnimeEnrichment = (
  id: string,
  locale: InterfaceLocale,
  country: string | null | undefined,
) =>
  useQuery({
    queryKey: ['anime', id, 'enrichment', locale, country ?? null],
    queryFn: async ({ signal }) =>
      fetchEnrichment(enrichmentUrl(id, locale, country ?? null), signal),
    enabled: country !== undefined,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
