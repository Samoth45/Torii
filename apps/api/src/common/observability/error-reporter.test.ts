import { describe, expect, it } from 'vitest';

import { ErrorReporter } from './error-reporter.js';
import { InMemoryServerErrorLog } from './observability.testing.js';

const personalData = /jane|example\.com|203\.0\.113|berserk|token|0f6e1a2b/i;

describe('ErrorReporter', () => {
  it('[NFR-RES-04] source errors are recorded without personal data', async () => {
    const log = new InMemoryServerErrorLog();
    const reporter = new ErrorReporter(log);

    await reporter.sourceError({
      source: 'mangadex',
      code: 'SOURCE_UNAVAILABLE',
      route: 'GET /api/works/0f6e1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b?q=berserk',
      httpStatus: 503,
      error: new Error(
        'fetch failed for https://api.mangadex.org/manga?title=berserk&token=abc from 203.0.113.7 (jane@example.com)',
      ),
    });

    expect(log.rows).toEqual([
      {
        code: 'SOURCE_UNAVAILABLE',
        route: 'GET /api/works/[id]',
        httpStatus: 503,
        message:
          'mangadex Error: fetch failed for https://api.mangadex.org/manga from [ip] ([email])',
      },
    ]);
    expect(JSON.stringify(log.rows)).not.toMatch(personalData);
  });

  it('[NFR-RGPD-08] an unexpected error is journaled with its route template and a filtered message', async () => {
    const log = new InMemoryServerErrorLog();
    await new ErrorReporter(log).unexpected(
      new TypeError('Cannot read user jane@example.com'),
      'POST /api/sync/push',
    );
    expect(log.rows).toEqual([
      {
        code: 'INTERNAL_ERROR',
        route: 'POST /api/sync/push',
        httpStatus: 500,
        message: 'TypeError: Cannot read user [email]',
      },
    ]);
  });
});
