export { SourcesModule } from './sources.module.js';
export { ANIME_ENRICHMENT_SOURCE } from './application/ports/anime-enrichment-source.js';
export type {
  AnimeEnrichmentError,
  AnimeEnrichmentParts,
  AnimeEnrichmentRecord,
  AnimeEnrichmentSource,
  SourceRelation,
} from './application/ports/anime-enrichment-source.js';
export { MANGA_SOURCE } from './application/ports/manga-source.js';
export type {
  MangaContentFilter,
  MangaOrder,
  MangaPage,
  MangaPerson,
  MangaRecord,
  MangaSearchQuery,
  MangaSource,
  MangaSourceError,
  MangaTag,
  OfficialLink,
} from './application/ports/manga-source.js';
export {
  AUTHOR_MAX_WORKS,
  MANGA_LOOKUP,
  MangaLookup,
} from './application/queries/manga-lookup.query.js';
export type {
  CoverUrls,
  MangaView,
  MangaViewPage,
} from './application/queries/manga-lookup.query.js';
export { ANIME_TMDB_LOOKUP, AnimeTmdbLookup } from './application/queries/anime-tmdb.query.js';
export type { AnimeTmdbView, TmdbSynopsis } from './application/queries/anime-tmdb.query.js';
export type { MatchedWork } from './application/tmdb-match.js';
