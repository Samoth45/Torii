// Sources module (hexagonal, ADR-027, specs 6.3): ports MangaSource (MangaDex, T-305),
// AnimeEnrichmentSource (Jikan, T-307) and TmdbSource (TMDB, T-308), with the anime → TMDB
// match (AnimeTmdbLookup, D-41). No route of its own: catalog, imports and recommendations read
// through its exports.
import { Module } from '@nestjs/common';

import { ANIME_ENRICHMENT_SOURCE } from './application/ports/anime-enrichment-source.js';
import { MANGA_SOURCE } from './application/ports/manga-source.js';
import { ANIME_TMDB_LOOKUP } from './application/queries/anime-tmdb.query.js';
import { MANGA_LOOKUP } from './application/queries/manga-lookup.query.js';
import { sourcesProviders } from './sources.providers.js';

@Module({
  providers: sourcesProviders,
  exports: [MANGA_SOURCE, MANGA_LOOKUP, ANIME_ENRICHMENT_SOURCE, ANIME_TMDB_LOOKUP],
})
export class SourcesModule {}
