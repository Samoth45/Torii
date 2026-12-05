// Global guard (D-02, ADR-004, NFR-SEC-07): every route but `/api/internal/*` requires the
// `x-proxy-secret` added by the front proxy, otherwise `403 ORIGIN_REJECTED`. The direct address
// of the API is thus unusable. With a valid secret, `x-client-ip` becomes the visitor IP (D-26).
import { isIP } from 'node:net';

import { Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';

import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/env.js';
import { ApiError } from '../errors/api-error.js';
import { setClientIp } from './client-ip.js';
import { isInternalRoute, secretMatches, singleHeader } from './request.js';
import type { GuardedRequest } from './request.js';

@Injectable()
export class ProxySecretGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    const proxied = secretMatches(
      singleHeader(request, 'x-proxy-secret'),
      this.config.PROXY_SECRET,
    );
    if (proxied) {
      const ip = singleHeader(request, 'x-client-ip');
      if (ip !== undefined && isIP(ip) !== 0) setClientIp(request, ip);
    }
    // Internal routes are called by the cron, without proxy: CronGuard decides.
    if (isInternalRoute(request)) return true;
    if (!proxied) throw new ApiError('ORIGIN_REJECTED');
    return true;
  }
}
