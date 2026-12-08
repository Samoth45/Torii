// Global guard (D-02, ADR-024): `/api/internal/*` requires `Authorization: Bearer <CRON_SECRET>`,
// the header the Vercel cron sends, otherwise `403 ORIGIN_REJECTED`. The proxy secret is not enough:
// the front proxy adds it to every visitor request. Other routes are left to ProxySecretGuard.
import { Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ApiError } from '../errors/api-error.js';
import { isInternalRoute, secretMatches, singleHeader } from './request.js';
import type { GuardedRequest } from './request.js';

@Injectable()
export class CronGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    if (!isInternalRoute(request)) return true;
    const authorization = singleHeader(request, 'authorization');
    if (!secretMatches(authorization, `Bearer ${this.config.CRON_SECRET}`)) {
      throw new ApiError('ORIGIN_REJECTED');
    }
    return true;
  }
}
