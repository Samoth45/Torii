import { Body, Controller, Get, Post } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { err, errorCodeSchema } from '@torii/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { configureApp } from '../../app.setup.js';
import { TestObservabilityModule } from '../observability/observability.testing.js';
import { ErrorsModule } from './errors.module.js';
import { resultToHttp } from './result-to-http.js';

const scoreSchema = z.object({ score: z.number().int().min(1, 'SCORE_OUT_OF_RANGE') });

@Controller('test')
class ErrorsTestController {
  @Get('unexpected')
  unexpected(): never {
    throw new Error('Connection to db.example.com failed for user@example.com');
  }

  @Get('not-found')
  notFound(): unknown {
    return resultToHttp(err('WORK_NOT_FOUND', { workId: 'a:1' }));
  }

  @Post('score')
  score(@Body({ schema: scoreSchema }) body: z.infer<typeof scoreSchema>): unknown {
    return body;
  }
}

let app: INestApplication;
let baseUrl: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [TestObservabilityModule, ErrorsModule],
    controllers: [ErrorsTestController],
  }).compile();
  app = configureApp(moduleRef.createNestApplication({ logger: false }));
  await app.listen(0, '127.0.0.1');
  baseUrl = `${await app.getUrl()}/api`;
});

afterAll(async () => {
  await app?.close();
});

const call = async (path: string, init?: RequestInit) => {
  const response = await fetch(`${baseUrl}${path}`, init);
  return { status: response.status, body: await response.json() };
};

const postJson = (path: string, body: string) =>
  call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

/** The envelope of specs 4.1: one stable code, optional details, nothing else. */
const errorEnvelope = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

/** Every string of a response: none may be natural language (NFR-I18N-04). */
const strings = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
};

describe('error responses', () => {
  it('[NFR-I18N-04] errors expose a code and no message', async () => {
    const responses = await Promise.all([
      call('/test/unexpected'),
      call('/test/not-found'),
      postJson('/test/score', JSON.stringify({ score: 0 })),
      call('/unknown-route'),
      postJson('/test/score', '{"score": '),
      postJson('/test/score', JSON.stringify({ score: 1, padding: 'x'.repeat(2_000_000) })),
    ]);

    expect(responses).toEqual([
      { status: 500, body: { error: { code: 'INTERNAL_ERROR' } } },
      { status: 404, body: { error: { code: 'WORK_NOT_FOUND', details: { workId: 'a:1' } } } },
      {
        status: 400,
        body: { error: { code: 'VALIDATION_FAILED', details: { paths: ['score'] } } },
      },
      { status: 404, body: { error: { code: 'NOT_FOUND' } } },
      { status: 400, body: { error: { code: 'VALIDATION_FAILED' } } },
      { status: 413, body: { error: { code: 'BATCH_TOO_LARGE' } } },
    ]);
    for (const { body } of responses) {
      expect(errorEnvelope.safeParse(body).success).toBe(true);
      for (const text of strings(body)) expect(text).not.toMatch(/\s/);
    }
  });

  it('[ADR-024] an unexpected error is journaled in server_errors, an expected one is not', async () => {
    TestObservabilityModule.log.rows.length = 0;
    await call('/test/unexpected');
    await call('/test/not-found');
    expect(TestObservabilityModule.log.rows).toEqual([
      {
        code: 'INTERNAL_ERROR',
        route: 'GET /api/test/unexpected',
        httpStatus: 500,
        message: 'Error: Connection to db.example.com failed for [email]',
      },
    ]);
  });

  it('[ADR-027] a valid input reaches the handler, parsed by its schema', async () => {
    expect(await postJson('/test/score', JSON.stringify({ score: 7, extra: true }))).toEqual({
      status: 201,
      body: { score: 7 },
    });
  });
});
