import { NestFactory } from '@nestjs/core';
import type { INestApplication, NestApplicationOptions } from '@nestjs/common';

import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { AppConfig } from './common/config/env.js';

/** Builds the app from a validated config (main.ts and integration tests). */
export const createApp = async (
  config: AppConfig,
  options: NestApplicationOptions = {},
): Promise<INestApplication> =>
  configureApp(await NestFactory.create(AppModule.forRoot(config), options));
