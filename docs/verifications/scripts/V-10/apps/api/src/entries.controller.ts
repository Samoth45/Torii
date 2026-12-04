import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { EntriesService } from './entries.service.js';

@Controller('entries')
export class EntriesController {
  // Injection par le type du paramètre : exige emitDecoratorMetadata (tsc) ou decoratorMetadata (SWC).
  constructor(private readonly entries: EntriesService) {}

  @Get('health')
  health(): { status: string } {
    return { status: 'ok' };
  }

  @Post('describe')
  @HttpCode(200)
  describe(@Body() body: unknown): unknown {
    return this.entries.describe(body);
  }
}
