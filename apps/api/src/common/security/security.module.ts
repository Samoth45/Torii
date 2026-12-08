import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { CronGuard } from './cron.guard.js';
import { CsrfGuard } from './csrf.guard.js';
import { ProxySecretGuard } from './proxy-secret.guard.js';

/**
 * Global guards, in this order: proxy secret (and visitor IP), then cron secret on `/internal/*`,
 * then CSRF on writes (NFR-SEC-06).
 */
@Module({
  providers: [
    { provide: APP_GUARD, useClass: ProxySecretGuard },
    { provide: APP_GUARD, useClass: CronGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class SecurityModule {}
