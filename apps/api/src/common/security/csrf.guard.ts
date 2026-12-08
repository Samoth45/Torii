// Global guard (specs 4.1, NFR-SEC-06): a request that changes state must carry
// `x-requested-with: torii` and an `Origin` equal to APP_ORIGIN, otherwise `403 ORIGIN_REJECTED`.
// A plain HTML form cannot set the custom header, and a cross-site request carries the other site's
// origin (or `null`). With the `SameSite=Lax` session cookie, this closes CSRF. Reads (GET, HEAD,
// OPTIONS) change nothing. `/api/internal/*` is called by the Vercel cron, server to server: CronGuard
// protects it. Writes from PR previews are refused too: they only read the staging API (D-28).
import { Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ApiError } from '../errors/api-error.js';
import { isInternalRoute, singleHeader } from './request.js';
import type { GuardedRequest } from './request.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'torii';

@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly appOrigin: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.appOrigin = new URL(config.APP_ORIGIN).origin;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    if (SAFE_METHODS.has((request.method ?? 'GET').toUpperCase())) return true;
    if (isInternalRoute(request)) return true;
    const sameApp =
      singleHeader(request, CSRF_HEADER) === CSRF_HEADER_VALUE &&
      singleHeader(request, 'origin') === this.appOrigin;
    if (!sameApp) throw new ApiError('ORIGIN_REJECTED');
    return true;
  }
}
