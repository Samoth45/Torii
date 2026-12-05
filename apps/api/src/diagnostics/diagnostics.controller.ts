// GET /api/diagnostics/client-ip (D-47, specs 4.3): the visitor IP as the API sees it for this
// request, read by the staging smoke test of NFR-SEC-03 (deploy-staging.yml). Not registered in
// production. Without a configured token or with a wrong `x-diagnostics-token`, it answers like a
// missing route. Behind ProxySecretGuard like every route, no rate limit. The IP is the caller's
// own: it is never logged, cached (`no-store`) or sent to Sentry.
import { Controller, Get, Header, Inject, Req } from '@nestjs/common';

import { APP_CONFIG } from '../common/config/config.module.js';
import type { AppConfig } from '../common/config/env.js';
import { ApiError } from '../common/errors/api-error.js';
import { clientIpOf } from '../common/security/client-ip.js';
import { secretMatches, singleHeader } from '../common/security/request.js';
import type { GuardedRequest } from '../common/security/request.js';

export interface ClientIpReport {
  readonly ip: string | null;
}

@Controller('diagnostics')
export class DiagnosticsController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get('client-ip')
  @Header('Cache-Control', 'no-store')
  clientIp(@Req() request: GuardedRequest): ClientIpReport {
    const token = this.config.DIAGNOSTICS_TOKEN;
    if (
      token === undefined ||
      !secretMatches(singleHeader(request, 'x-diagnostics-token'), token)
    ) {
      throw new ApiError('NOT_FOUND');
    }
    return { ip: clientIpOf(request) ?? null };
  }
}
