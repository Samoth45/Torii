// Public catalog routes (specs 4.3). Answers may be cached by the CDN: no user data in them.
import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import { animeDetailsQuerySchema, catalogSearchQuerySchema, workIdSchema } from '@torii/shared';
import type {
  AnimeDetails,
  AnimeDetailsQuery as AnimeDetailsOptions,
  CatalogSearchQuery,
  CatalogSearchResponse,
} from '@torii/shared';

import { resultToHttp } from '../common/errors/result-to-http.js';
import { AnimeDetailsQuery } from './queries/anime-details.query.js';
import { SearchWorksQuery } from './queries/search-works.query.js';

/** `Cache-Control` of the public answers (4.3). */
export const PUBLIC_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=3600';

@Controller('catalog')
export class CatalogSearchController {
  constructor(@Inject(SearchWorksQuery) private readonly search: SearchWorksQuery) {}

  @Get('search')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async find(
    @Query({ schema: catalogSearchQuerySchema }) query: CatalogSearchQuery,
  ): Promise<CatalogSearchResponse> {
    return this.search.execute(query);
  }
}

@Controller('anime')
export class AnimeController {
  constructor(@Inject(AnimeDetailsQuery) private readonly details: AnimeDetailsQuery) {}

  @Get(':id')
  @Header('Cache-Control', PUBLIC_CACHE_CONTROL)
  async findOne(
    @Param('id', { schema: workIdSchema }) id: string,
    @Query({ schema: animeDetailsQuerySchema }) options: AnimeDetailsOptions,
  ): Promise<AnimeDetails> {
    return resultToHttp(await this.details.execute(id, options));
  }
}
