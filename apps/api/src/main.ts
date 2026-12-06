// Entry point (Vercel since T-109, `pnpm dev` locally on port 4000). The environment is validated
// before NestJS starts: a missing or invalid variable stops the API (specs 6.3, 9.2).
// Vercel's NestJS preset only accepts an entry point that imports NestJS itself: the app is built
// here with NestFactory, as createApp (app.factory.ts) does for the tests.
// No top-level await on listen(): Vercel intercepts listen() and the module must finish loading,
// otherwise the function never becomes ready ("Application initialization timed out").
import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { parseEnv } from './common/config/env.js';

const config = parseEnv(process.env);

const bootstrap = async (): Promise<void> => {
  const app = configureApp(await NestFactory.create(AppModule.forRoot(config)));
  await app.listen(config.PORT);
};

bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
