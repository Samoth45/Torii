// Public catalog routes (specs 4.3). Answers may be cached by the CDN: no user data in them.
import { Controller, Get, Header, Inject, Param, Query, Res } from '@nestjs/common';
import {
  animeDetailsQuerySchema,
  animeEnrichmentQuerySchema,
  animeRankingQuerySchema,
  animeSeasonQuerySchema,
  catalogSearchQuerySchema,
  mangaAuthorQuerySchema,
  mangaDetailsQuerySchema,
  mangaRankingQuerySchema,
  mangadexIdSchema,
  popularQuerySchema,
  seasonSchema,
  seasonYearSchema,
  studioQuerySchema,
  studioSlugSchema,
  tagListQuerySchema,
  workIdSchema,
} from '@torii/shared';
import type {
  AnimeDetails,
  AnimeDetailsQuery as AnimeDetailsOptions,
  AnimeEnrichment,
  AnimeEnrichmentQuery as AnimeEnrichmentOptions,
  AnimeRankingQuery as AnimeRankingOptions,
  AnimeRankingResponse,
  AnimeSeasonQuery as AnimeSeasonOptions,
  CatalogSearchQuery,
  CatalogSearchResponse,
  MangaAuthorQuery as MangaAuthorOptions,
  MangaAuthorResponse,
  MangaDetails,
  MangaDetailsQuery as MangaDetailsOptions,
  MangaRankingQuery as MangaRankingOptions,
  MangaRankingResponse,
  PopularQuery as PopularOptions,
  PopularResponse,
  Season,
  StudioQuery as StudioOptions,
  StudioResponse,
  TagListQuery as TagListOptions,
  TagListResponse,
  WorkSummary,
} from '@torii/shared';

import { resultToHttp } from '../common/errors/result-to-http.js';
import { AnimeDetailsQuery } from './queries/anime-details.query.js';
import { AnimeEnrichmentQuery } from './queries/anime-enrichment.query.js';
import { AnimeRankingQuery } from './queries/anime-ranking.query.js';
import { AnimeSeasonQuery } from './queries/anime-season.query.js';
import { MangaAuthorQuery } from './queries/manga-author.query.js';
import { MangaDetailsQuery } from './queries/manga-details.query.js';
import { MangaRankingQuery } from './queries/manga-ranking.query.js';
import { PopularWorksQuery } from './queries/popular.query.js';
import { SearchWorksQuery } from './queries/search-works.query.js';
import { StudioQuery } from './queries/studio.query.js';
import { TagGroupsQuery } from './queries/tags.query.js';

/** `Cache-Control` of the public answers (4.3). */
export const PUBLIC_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=3600';

interface HeaderResponse {
  setHeader(name: string, value: string): unknown;
}

@Controller('catalog')
export class CatalogSearchController {
  constructor(@Inject(SearchWorksQuery) private readonly search: SearchWorksQuery) {}

  /** A degraded answer (manga block without its source) is not kept by the CDN (NFR-RES-01). */
  @Get('search')
  async find(
    @Query({ schema: catalogSearchQuerySchema }) query: CatalogSearchQuery,
    @Res({ passthrough: true }) response: HeaderResponse,
  ): Promise<CatalogSearchResponse> {
    const result = await this.search.execute(query);
    response.setHeader(
      'Cache-Control',
      result.manga?.error === undefined ? PUBLIC_CACHE_CONTROL : 'no-store',
    );
    return result;
  }
}

@Controller('tags')
export class TagsController {
  constructor(@Inject(TagGroupsQuery) private readonly tags: TagGroupsQuery) {}

  /** Tag groups of a source for the menus (T-313). MangaDex down: `503 SOURCE_UNAVAILABLE`. */
  @Get()
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async find(
    @Query({ schema: tagListQuerySchema }) query: TagListOptions,
  ): Promise<TagListResponse> {
    return resultToHttp(await this.tags.execute(query));
  }
}

@Controller('anime')
export class AnimeController {
  constructor(
    @Inject(AnimeDetailsQuery) private readonly details: AnimeDetailsQuery,
    @Inject(AnimeEnrichmentQuery) private readonly enrichment: AnimeEnrichmentQuery,
    @Inject(AnimeSeasonQuery) private readonly seasons: AnimeSeasonQuery,
    @Inject(AnimeRankingQuery) private readonly rankings: AnimeRankingQuery,
  ) {}

  @Get('seasons/:year/:season')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async findSeason(
    @Param('year', { schema: seasonYearSchema }) year: number,
    @Param('season', { schema: seasonSchema }) season: Season,
    @Query({ schema: animeSeasonQuerySchema }) options: AnimeSeasonOptions,
  ): Promise<WorkSummary[]> {
    return this.seasons.execute({ year, season }, options);
  }

  /** Declared before `:id`, which would take `rankings` for an identifier. */
  @Get('rankings')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async rank(
    @Query({ schema: animeRankingQuerySchema }) query: AnimeRankingOptions,
  ): Promise<AnimeRankingResponse> {
    return this.rankings.execute(query);
  }

  /** An answer missing a block because the source failed is not kept by the CDN (NFR-RES-01). */
  @Get(':id/enrichment')
  async enrich(
    @Param('id', { schema: workIdSchema }) id: string,
    @Query({ schema: animeEnrichmentQuerySchema }) options: AnimeEnrichmentOptions,
    @Res({ passthrough: true }) response: HeaderResponse,
  ): Promise<AnimeEnrichment> {
    const view = resultToHttp(await this.enrichment.execute(id, options));
    response.setHeader('Cache-Control', view.complete ? PUBLIC_CACHE_CONTROL : 'no-store');
    return view.enrichment;
  }

  @Get(':id')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async findOne(
    @Param('id', { schema: workIdSchema }) id: string,
    @Query({ schema: animeDetailsQuerySchema }) options: AnimeDetailsOptions,
  ): Promise<AnimeDetails> {
    return resultToHttp(await this.details.execute(id, options));
  }
}

@Controller('manga')
export class MangaController {
  constructor(
    @Inject(MangaDetailsQuery) private readonly details: MangaDetailsQuery,
    @Inject(MangaAuthorQuery) private readonly authors: MangaAuthorQuery,
    @Inject(MangaRankingQuery) private readonly rankings: MangaRankingQuery,
  ) {}

  /** Declared before `:mangadexId`. MangaDex down: `503 SOURCE_UNAVAILABLE`. */
  @Get('rankings')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async rank(
    @Query({ schema: mangaRankingQuerySchema }) query: MangaRankingOptions,
  ): Promise<MangaRankingResponse> {
    return resultToHttp(await this.rankings.execute(query));
  }

  @Get('authors/:mangadexAuthorId')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async findAuthor(
    @Param('mangadexAuthorId', { schema: mangadexIdSchema }) id: string,
    @Query({ schema: mangaAuthorQuerySchema }) options: MangaAuthorOptions,
  ): Promise<MangaAuthorResponse> {
    return resultToHttp(await this.authors.execute(id, options));
  }

  @Get(':mangadexId')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async findOne(
    @Param('mangadexId', { schema: mangadexIdSchema }) id: string,
    @Query({ schema: mangaDetailsQuerySchema }) options: MangaDetailsOptions,
  ): Promise<MangaDetails> {
    return resultToHttp(await this.details.execute(id, options));
  }
}

@Controller('studios')
export class StudiosController {
  constructor(@Inject(StudioQuery) private readonly studios: StudioQuery) {}

  /** The anime of a studio (CAT-05). The router decodes the slug (`%2F` stays in one segment). */
  @Get(':slug')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async findOne(
    @Param('slug', { schema: studioSlugSchema }) slug: string,
    @Query({ schema: studioQuerySchema }) options: StudioOptions,
  ): Promise<StudioResponse> {
    return resultToHttp(await this.studios.execute(slug, options));
  }
}

@Controller('popular')
export class PopularController {
  constructor(@Inject(PopularWorksQuery) private readonly popular: PopularWorksQuery) {}

  /** Popular works of one media type, with their source (DISC-06). */
  @Get()
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async find(
    @Query({ schema: popularQuerySchema }) query: PopularOptions,
  ): Promise<PopularResponse> {
    return resultToHttp(await this.popular.execute(query));
  }
}
