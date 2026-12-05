// GET /api/health (specs 4.3): `{ postgres, redis }`, 200 when both are `ok`, 503 otherwise.
// Called by job-check.yml (ADR-024). Protected by the proxy secret from T-107 (ProxySecretGuard).
import { Controller, Get, Inject, Res } from '@nestjs/common';

import { HealthService } from './health.service.js';
import type { HealthReport } from './health.service.js';

interface StatusResponse {
  status(code: number): unknown;
}

@Controller('health')
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get()
  async check(@Res({ passthrough: true }) response: StatusResponse): Promise<HealthReport> {
    const report = await this.health.check();
    const healthy = report.postgres === 'ok' && report.redis === 'ok';
    response.status(healthy ? 200 : 503);
    return report;
  }
}
