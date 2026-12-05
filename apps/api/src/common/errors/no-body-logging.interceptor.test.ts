import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { isNoBodyLogging, NoBodyLoggingInterceptor } from './no-body-logging.interceptor.js';

const contextFor = (request: object) =>
  ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

const handler = (result: () => unknown): CallHandler => ({
  handle: () => {
    try {
      return of(result());
    } catch (error) {
      return throwError(() => error);
    }
  },
});

describe('NoBodyLogging', () => {
  it('[NFR-RGPD-08] removes the request body before an error reaches the error reporting', async () => {
    const request = { body: { list: [{ workId: 'a:1', score: 9 }] } };
    const failure = new Error('boom');

    const run = new NoBodyLoggingInterceptor().intercept(
      contextFor(request),
      handler(() => {
        throw failure;
      }),
    );

    await expect(lastValueFrom(run)).rejects.toBe(failure);
    expect(request.body).toBeUndefined();
    expect(isNoBodyLogging(request)).toBe(true);
  });

  it('[NFR-RGPD-08] lets a successful response through and marks the request', async () => {
    const request = { body: { items: [] } };

    const run = new NoBodyLoggingInterceptor().intercept(
      contextFor(request),
      handler(() => 'done'),
    );

    await expect(lastValueFrom(run)).resolves.toBe('done');
    expect(isNoBodyLogging(request)).toBe(true);
    expect(isNoBodyLogging({ body: {} })).toBe(false);
  });
});
