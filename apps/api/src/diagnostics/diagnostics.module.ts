import { Module } from '@nestjs/common';

import { DiagnosticsController } from './diagnostics.controller.js';

/** Imported by AppModule outside production only (D-47). */
@Module({ controllers: [DiagnosticsController] })
export class DiagnosticsModule {}
