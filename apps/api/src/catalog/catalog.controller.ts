// Public catalog routes (specs 4.3). Answers may be cached by the CDN: no user data in them.
import { Controller, Get, Header, Inject, Param, Query, Res } from '@nestjs/common';
import {
  animeDetailsQuerySchema,
  animeEnrichmentQuerySchema,
  catalogSearchQuerySchema,
  mangaAuthorQuerySchema,
  mangaDetailsQuerySchema,
  mangadexIdSchema,
  tagListQuerySchema,
  workIdSchema,
} from '@torii/shared';
import type {
  AnimeDetails,
  AnimeDetailsQuery as AnimeDetailsOptions,
  AnimeEnrichment,
  AnimeEnrichmentQuery as AnimeEnrichmentOptions,
  CatalogSearchQuery,
  CatalogSearchResponse,
  MangaAuthorQuery as MangaAuthorOptions,
  MangaAuthorResponse,
  MangaDetails,
  MangaDetailsQuery as MangaDetailsOptions,
  TagListQuery as TagListOptions,
  TagListResponse,
} from '@torii/shared';

import { resultToHttp } from '../common/errors/result-to-http.js';
import { AnimeDetailsQuery } from './queries/anime-details.query.js';
import { AnimeEnrichmentQuery } from './queries/anime-enrichment.query.js';
import { MangaAuthorQuery } from './queries/manga-author.query.js';
import { MangaDetailsQuery } from './queries/manga-details.query.js';
import { SearchWorksQuery } from './queries/search-works.query.js';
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
  ) {}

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
  ) {}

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
