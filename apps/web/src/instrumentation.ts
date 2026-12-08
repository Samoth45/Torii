// Runs once when the server starts: a missing or invalid variable stops it (specs 9.1). Then
// starts Sentry for the server side of the front (specs 7.6, D-43), same privacy settings.
import * as Sentry from '@sentry/nextjs';

export const register = async (): Promise<void> => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { serverEnv } = await import('./config/env');
  const env = serverEnv();
  const { isEuDsn, serverSentryOptions } = await import('./sentry/sentry-options');
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN;
  if (isEuDsn(dsn)) Sentry.init(serverSentryOptions({ dsn, environment: env.APP_ENV }));
};

/** Errors of Server Components, route handlers and proxy.ts (no-op while Sentry is off). */
export const onRequestError = Sentry.captureRequestError;
