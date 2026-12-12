import { Module } from '@nestjs/common';
import type { DbClient } from '@torii/db';

import { DB } from '../common/db/db.module.js';
import { AnimeController, CatalogSearchController } from './catalog.controller.js';
import { AnimeDetailsQuery } from './queries/anime-details.query.js';
import { SearchWorksQuery } from './queries/search-works.query.js';

/** CQRS queries only, direct SQL read models without ports (ADR-027, specs 6.3). */
@Module({
  controllers: [CatalogSearchController, AnimeController],
  providers: [
    {
      provide: SearchWorksQuery,
      useFactory: (db: DbClient) => new SearchWorksQuery(db.db),
      inject: [DB],
    },
    {
      provide: AnimeDetailsQuery,
      useFactory: (db: DbClient) => new AnimeDetailsQuery(db.db),
      inject: [DB],
    },
  ],
})
export class CatalogModule {}
