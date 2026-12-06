import { createServer } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';

import { Body, Controller, Post, UseInterceptors } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as Sentry from '@sentry/nestjs';
import type { ErrorEvent } from '@sentry/nestjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { configureApp } from '../../app.setup.js';
import { ErrorsModule } from '../errors/errors.module.js';
import { NoBodyLoggingInterceptor } from '../errors/no-body-logging.interceptor.js';
import { TestObservabilityModule } from './observability.testing.js';
import { scrubServerBreadcrumb, sentryOptions } from './sentry.js';

const bodySchema = z.object({ entries: z.array(z.string()) });

@Controller('test')
class FailingController {
  @Post('works/:workId/fail')
  @UseInterceptors(NoBodyLoggingInterceptor)
  fail(@Body({ schema: bodySchema }) body: z.infer<typeof bodySchema>): never {
    throw new Error(`List of jane@example.com failed (${body.entries.length}) at /works/12345?x=1`);
  }
}

/** Envelope = JSON lines: envelope header, then item header and item payload pairs. */
const eventsOf = (body: string | Uint8Array): ErrorEvent[] => {
  const lines = (typeof body === 'string' ? body : new TextDecoder().decode(body))
    .split('\n')
    .filter((line) => line !== '');
  const events: ErrorEvent[] = [];
  for (let i = 1; i + 1 < lines.length; i += 2) {
    const header = JSON.parse(lines[i] ?? '{}') as { type?: string };
    if (header.type === 'event') events.push(JSON.parse(lines[i + 1] ?? '{}') as ErrorEvent);
  }
  return events;
};

const events: ErrorEvent[] = [];

let app: INestApplication;
let baseUrl: string;

beforeAll(async () => {
  Sentry.init({
    ...sentryOptions({ APP_ENV: 'ci', SENTRY_DSN: 'https://public@o1.ingest.de.sentry.io/1' }),
    // Collects the envelopes instead of sending them.
    transport: (options) =>
      Sentry.createTransport(options, (request) => {
        events.push(...eventsOf(request.body));
        return Promise.resolve({ statusCode: 200 });
      }),
  });
  const moduleRef = await Test.createTestingModule({
    imports: [TestObservabilityModule, ErrorsModule],
    controllers: [FailingController],
  }).compile();
  app = configureApp(moduleRef.createNestApplication({ logger: false }));
  await app.listen(0, '127.0.0.1');
  baseUrl = `${await app.getUrl()}/api`;
});

afterAll(async () => {
  await app?.close();
  await Sentry.close();
});

describe('Sentry of the API', () => {
  it('[NFR-RGPD-08] error reports contain no personal data', async () => {
    const response = await fetch(`${baseUrl}/test/works/12345/fail?email=jane@example.com`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'session=secret-session-cookie',
        'x-client-ip': '203.0.113.7',
        'x-forwarded-for': '203.0.113.7',
        'user-agent': 'Mozilla/5.0 PersonalBrowser',
      },
      body: JSON.stringify({ entries: ['Berserk', 'Monster'] }),
    });
    expect(response.status).toBe(500);
    await Sentry.flush(2000);

    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event?.transaction).toBe('POST /api/test/works/:workId/fail');
    expect(event?.exception?.values?.[0]?.value).toBe('List of [email] failed (2) at /works/[id]');
    expect(event?.user).toBeUndefined();
    expect(event?.request).toEqual({ method: 'POST' });
    expect(JSON.stringify(event)).not.toMatch(
      /jane|example\.com|203\.0\.113|secret-session|PersonalBrowser|Berserk|Monster|12345/,
    );
  });

  it('[NFR-RGPD-08] outgoing request breadcrumbs keep the method, status and path template only', () => {
    expect(
      scrubServerBreadcrumb({
        category: 'http',
        data: {
          method: 'GET',
          status_code: 503,
          url: 'https://api.mangadex.org/manga/0f6e1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b?title=x',
          'http.query': 'title=x',
        },
      }),
    ).toEqual({
      category: 'http',
      data: { method: 'GET', status_code: 503, url: 'https://api.mangadex.org/manga/[id]' },
    });
    expect(scrubServerBreadcrumb({ category: 'console', message: 'jane@example.com' })).toBeNull();
  });

  it('[D-48] outgoing requests carry no Sentry trace headers', async () => {
    // A source (MangaDex, Jikan, TMDB) or Upstash must not get sentry-trace or baggage: baggage holds
    // the organisation id, the public key, the release and the environment.
    const received: IncomingHttpHeaders[] = [];
    const source = createServer((request, response) => {
      received.push(request.headers);
      response.end('{}');
    });
    await new Promise<void>((resolve) => source.listen(0, '127.0.0.1', resolve));
    const address = source.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    try {
      await Sentry.startNewTrace(async () => {
        await fetch(`http://127.0.0.1:${port}/manga`);
      });
    } finally {
      source.close();
    }

    expect(received).toHaveLength(1);
    expect(received[0]).not.toHaveProperty('sentry-trace');
    expect(received[0]).not.toHaveProperty('baggage');
    expect(received[0]).not.toHaveProperty('traceparent');
  });
});
