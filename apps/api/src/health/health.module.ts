import { Module } from '@nestjs/common';

import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

/** Simple layers: controller → service → Drizzle and Redis (ADR-027). */
@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
