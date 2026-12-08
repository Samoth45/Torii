// Adapter of the WikidataSource port: the public SPARQL endpoint (CC0, D-33, D-41, V-03 § 13.2).
// One query per key, at least 60 s apart, with an explicit User-Agent: on 29/11/2026 the endpoint
// allowed 1 query per minute. A query that keeps failing makes the source "not read in full".
import type {
  SourceResult,
  TmdbMappingErrorCode,
  WikidataKey,
  WikidataSource,
  WikidataStatement,
} from '../application/ports.js';

export const WIKIDATA_ENDPOINT = 'https://query.wikidata.org/sparql';

/** Wikidata properties of the keys (MAL, AniList, AniDB). */
const KEY_PROPERTIES: Readonly<Record<WikidataKey, string>> = {
  mal: 'P4086',
  anilist: 'P8729',
  anidb: 'P5646',
};

/** Spacing between two queries (V-03 § 13.2). */
export const QUERY_SPACING_MS = 60_000;
/** Wait before trying a refused query again, and the number of extra tries. */
export const RETRY_DELAY_MS = 70_000;
const RETRIES = 2;
const RETRY_STATUSES = new Set([429, 502, 503, 504]);

export interface WikidataSparqlSourceOptions {
  readonly fetch: typeof fetch;
  readonly userAgent: string;
  readonly wait: (milliseconds: number) => Promise<void>;
  readonly endpoint?: string;
}

/** TMDB series P4983, movie P4947, season P12558 with the series of its parent P179. */
export const sparqlQuery = (
  key: WikidataKey,
): string => `SELECT ?key ?item ?tv ?movie ?season ?parentTv WHERE {
  ?item wdt:${KEY_PROPERTIES[key]} ?key .
  { ?item wdt:P4983 ?tv . }
  UNION { ?item wdt:P4947 ?movie . }
  UNION {
    ?item wdt:P12558 ?season .
    OPTIONAL { ?item wdt:P179 ?parent . ?parent wdt:P4983 ?parentTv . }
  }
}`;

type Binding = Partial<
  Record<'key' | 'item' | 'tv' | 'movie' | 'season' | 'parentTv', { value: string }>
>;

const tmdbId = (binding: { value: string } | undefined): number | undefined =>
  binding !== undefined && /^\d+$/.test(binding.value) ? Number(binding.value) : undefined;

export class WikidataSparqlSource implements WikidataSource {
  private queried = false;

  constructor(private readonly options: WikidataSparqlSourceOptions) {}

  async statements(
    key: WikidataKey,
  ): Promise<SourceResult<readonly WikidataStatement[], TmdbMappingErrorCode>> {
    for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
      if (this.queried) await this.options.wait(attempt === 0 ? QUERY_SPACING_MS : RETRY_DELAY_MS);
      this.queried = true;
      let response: Response;
      try {
        response = await this.options.fetch(this.options.endpoint ?? WIKIDATA_ENDPOINT, {
          method: 'POST',
          headers: {
            'User-Agent': this.options.userAgent,
            Accept: 'application/sparql-results+json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ query: sparqlQuery(key), format: 'json' }).toString(),
        });
      } catch {
        continue;
      }
      if (RETRY_STATUSES.has(response.status)) continue;
      if (!response.ok) return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
      try {
        const body = (await response.json()) as { results?: { bindings?: Binding[] } };
        const bindings = body.results?.bindings;
        if (!Array.isArray(bindings)) return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
        return { ok: true, value: bindings.flatMap((binding) => toStatement(key, binding)) };
      } catch {
        // A truncated body (the endpoint stops at its own timeout) is a source not read in full.
        return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
      }
    }
    return { ok: false, error: 'TMDB_SOURCE_UNAVAILABLE' };
  }
}

const toStatement = (key: WikidataKey, binding: Binding): WikidataStatement[] => {
  const value = binding.key?.value;
  const item = binding.item?.value.split('/').pop();
  if (value === undefined || item === undefined || !/^Q\d+$/.test(item)) return [];
  const tv = tmdbId(binding.tv);
  const movie = tmdbId(binding.movie);
  const seasonId = tmdbId(binding.season);
  const parentTv = tmdbId(binding.parentTv);
  if (tv === undefined && movie === undefined && seasonId === undefined) return [];
  return [
    {
      key,
      value,
      item,
      ...(tv === undefined ? {} : { tv }),
      ...(movie === undefined ? {} : { movie }),
      ...(seasonId === undefined ? {} : { seasonId }),
      ...(parentTv === undefined ? {} : { parentTv }),
    },
  ];
};
