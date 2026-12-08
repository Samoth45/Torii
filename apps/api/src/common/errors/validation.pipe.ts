// Input validation with the Zod schemas of packages/shared through NestJS Standard Schema support
// (specs 4.1): `400 VALIDATION_FAILED`, the failing paths in `details.paths`, no message.
import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { StandardSchemaValidationPipeOptions } from '@nestjs/common';

import { ApiError } from './api-error.js';

type Issues = Parameters<NonNullable<StandardSchemaValidationPipeOptions['exceptionFactory']>>[0];

/** `['entries', 0, 'score']` → `entries.0.score`; the root is the empty string. */
export const issuePaths = (issues: Issues): string[] => {
  const paths = issues.map((issue) =>
    (issue.path ?? [])
      .map((segment) => String(typeof segment === 'object' ? segment.key : segment))
      .join('.'),
  );
  return [...new Set(paths)];
};

export const createValidationPipe = (): StandardSchemaValidationPipe =>
  new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => new ApiError('VALIDATION_FAILED', { paths: issuePaths(issues) }),
  });
