import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';

import { GlobalExceptionFilter } from './global-exception.filter.js';
import { createValidationPipe } from './validation.pipe.js';

/** Global error filter and validation pipe, for every route of the app. */
@Module({
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
})
export class ErrorsModule {}
