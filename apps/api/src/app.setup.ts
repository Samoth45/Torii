import type { INestApplication } from '@nestjs/common';

/**
 * Settings shared by the app and the tests. Routes live under `/api` (specs 4.1): the Next.js proxy
 * (T-107) forwards `/api/*` unchanged.
 */
export const configureApp = <T extends INestApplication>(app: T): T => {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  return app;
};
