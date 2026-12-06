// Browser error tracking (specs 7.6, D-43): runs before the app becomes interactive. Without an EU
// DSN (dev, CI, PR previews), Sentry stays off and nothing leaves the browser.
import * as Sentry from '@sentry/nextjs';

import { browserSentryOptions, isEuDsn } from './sentry/sentry-options';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (isEuDsn(dsn)) {
  Sentry.init(browserSentryOptions({ dsn, environment: process.env.NEXT_PUBLIC_APP_ENV }));
}
