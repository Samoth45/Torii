import { Module } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';

import { CatalogModule } from './catalog/index.js';
import { CacheModule } from './common/cache/cache.module.js';
import { ConfigModule } from './common/config/config.module.js';
import type { AppConfig } from './common/config/env.js';
import { DbModule } from './common/db/db.module.js';
import { ErrorsModule } from './common/errors/errors.module.js';
import { RateLimitModule } from './common/rate-limit/rate-limit.module.js';
import { ObservabilityModule } from './common/observability/observability.module.js';
import { SecurityModule } from './common/security/security.module.js';
import { DiagnosticsModule } from './diagnostics/diagnostics.module.js';
import { HealthModule } from './health/health.module.js';
import { SourcesModule } from './sources/index.js';

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        DbModule,
        CacheModule,
        ObservabilityModule,
        ErrorsModule,
        SecurityModule,
        RateLimitModule,
        HealthModule,
        SourcesModule,
        CatalogModule,
        // Never registered in production: the route does not exist there (D-47).
        ...(config.APP_ENV === 'prod' ? [] : [DiagnosticsModule]),
      ],
    };
  }
}
