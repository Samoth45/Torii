import type { INestApplication } from '@nestjs/common';

import { securityHeadersMiddleware } from './common/security/security-headers.js';

/**
 * Settings shared by the app and the tests. Routes live under `/api` (specs 4.1): the Next.js proxy
 * (T-107) forwards `/api/*` unchanged. Security headers on every response (NFR-SEC-06), no
 * `X-Powered-By`.
 */
export const configureApp = <T extends INestApplication>(app: T): T => {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  (app.getHttpAdapter().getInstance() as { disable(setting: string): unknown }).disable(
    'x-powered-by',
  );
  app.use(securityHeadersMiddleware);
  return app;
};
