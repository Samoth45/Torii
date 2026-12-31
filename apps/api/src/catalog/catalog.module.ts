import { Logger, Module } from '@nestjs/common';
import type { DbClient } from '@torii/db';

import { DB } from '../common/db/db.module.js';
import type { AnimeEnrichmentSource, AnimeTmdbLookup, MangaLookup } from '../sources/index.js';
import {
  ANIME_ENRICHMENT_SOURCE,
  ANIME_TMDB_LOOKUP,
  MANGA_LOOKUP,
  SourcesModule,
} from '../sources/index.js';
import {
  AnimeController,
  CatalogSearchController,
  MangaController,
  PopularController,
  StudiosController,
  TagsController,
} from './catalog.controller.js';
import { AnimeDetailsQuery } from './queries/anime-details.query.js';
import { AnimeEnrichmentQuery } from './queries/anime-enrichment.query.js';
import { sqlAnimeEnrichmentWorks } from './queries/anime-enrichment.sql.js';
import { AnimeRankingQuery } from './queries/anime-ranking.query.js';
import { AnimeSeasonQuery } from './queries/anime-season.query.js';
import { MangaAuthorQuery } from './queries/manga-author.query.js';
import { MangaDetailsQuery } from './queries/manga-details.query.js';
import { MangaRankingQuery } from './queries/manga-ranking.query.js';
import { sqlMangaWorks } from './queries/manga-works.sql.js';
import { PopularWorksQuery } from './queries/popular.query.js';
import { SearchMangaQuery } from './queries/search-manga.query.js';
import { SearchWorksQuery } from './queries/search-works.query.js';
import { StudioQuery } from './queries/studio.query.js';
import { TagGroupsQuery } from './queries/tags.query.js';

/**
 * CQRS queries only, direct SQL read models without ports (ADR-027, specs 6.3). Manga come from
 * the sources module; the details page also refreshes the snapshot of a referenced manga (T-306).
 * The anime enrichment reads the Jikan v4 source (T-307) and TMDB (T-308) through the same module.
 */
@Module({
  imports: [SourcesModule],
  controllers: [
    CatalogSearchController,
    TagsController,
    AnimeController,
    MangaController,
    PopularController,
    StudiosController,
  ],
  providers: [
    {
      provide: SearchWorksQuery,
      useFactory: (db: DbClient, lookup: MangaLookup) =>
        new SearchWorksQuery(db.db, new SearchMangaQuery(lookup, sqlMangaWorks(db.db))),
      inject: [DB, MANGA_LOOKUP],
    },
    {
      provide: TagGroupsQuery,
      useFactory: (db: DbClient, lookup: MangaLookup) => {
        // Tag name only, never personal data: the label file needs this tag (T-313).
        const logger = new Logger('TagLabels');
        return new TagGroupsQuery(db.db, lookup, (key) =>
          logger.warn(`mangadex_tag_unlabelled tag=${key}`),
        );
      },
      inject: [DB, MANGA_LOOKUP],
    },
    {
      provide: AnimeDetailsQuery,
      useFactory: (db: DbClient) => new AnimeDetailsQuery(db.db),
      inject: [DB],
    },
    {
      provide: AnimeEnrichmentQuery,
      useFactory: (db: DbClient, source: AnimeEnrichmentSource, tmdb: AnimeTmdbLookup) =>
        new AnimeEnrichmentQuery(source, tmdb, sqlAnimeEnrichmentWorks(db.db)),
      inject: [DB, ANIME_ENRICHMENT_SOURCE, ANIME_TMDB_LOOKUP],
    },
    {
      provide: AnimeSeasonQuery,
      useFactory: (db: DbClient) => new AnimeSeasonQuery(db.db),
      inject: [DB],
    },
    {
      provide: AnimeRankingQuery,
      useFactory: (db: DbClient) => new AnimeRankingQuery(db.db),
      inject: [DB],
    },
    {
      provide: StudioQuery,
      useFactory: (db: DbClient) => new StudioQuery(db.db),
      inject: [DB],
    },
    {
      provide: MangaRankingQuery,
      useFactory: (db: DbClient, lookup: MangaLookup) =>
        new MangaRankingQuery(lookup, sqlMangaWorks(db.db)),
      inject: [DB, MANGA_LOOKUP],
    },
    {
      provide: PopularWorksQuery,
      useFactory: (db: DbClient, manga: MangaRankingQuery) => new PopularWorksQuery(db.db, manga),
      inject: [DB, MangaRankingQuery],
    },
    {
      provide: MangaDetailsQuery,
      useFactory: (db: DbClient, lookup: MangaLookup) =>
        new MangaDetailsQuery(lookup, sqlMangaWorks(db.db)),
      inject: [DB, MANGA_LOOKUP],
    },
    {
      provide: MangaAuthorQuery,
      useFactory: (db: DbClient, lookup: MangaLookup) =>
        new MangaAuthorQuery(lookup, sqlMangaWorks(db.db)),
      inject: [DB, MANGA_LOOKUP],
    },
  ],
})
export class CatalogModule {}
