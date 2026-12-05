// Runs dependency-cruiser with the repo rules on the violation fixtures (same layout as the repo)
// and checks that every rule fails where it should, and only there.
import { fileURLToPath } from 'node:url';

import { cruise } from 'dependency-cruiser';
import type { ICruiseResult } from 'dependency-cruiser';
import { beforeAll, describe, expect, it } from 'vitest';

import config from '../dependency-cruiser.js';

const fixtures = fileURLToPath(new URL('../dependency-cruiser/fixtures', import.meta.url));

/** Violations found in the fixtures, as `rule: from → to`, sorted. */
let violations: string[];

const violationsFrom = (prefix: string): string[] =>
  violations.filter((violation) => violation.split(': ')[1]?.startsWith(prefix));

beforeAll(async () => {
  const { output } = await cruise(['packages', 'apps'], {
    ...config.options,
    exclude: { path: '(^|/)node_modules/' },
    baseDir: fixtures,
    validate: true,
    ruleSet: { forbidden: config.forbidden ?? [] },
  });
  const result = output as ICruiseResult;
  violations = result.summary.violations
    .map(({ rule, from, to }) => `${rule.name}: ${from} → ${to}`)
    .sort();
});

describe('dependency rules', () => {
  it('[NFR-MAINT-04] shared imports only zod', () => {
    expect(violationsFrom('packages/shared/')).toEqual([
      'shared-only-zod-in-tests: packages/shared/src/imports-other-package.test.ts → date-fns',
      'shared-only-zod: packages/shared/src/imports-node-builtin.ts → fs/promises',
      'shared-only-zod: packages/shared/src/imports-other-package.ts → date-fns',
    ]);
  });

  it('[NFR-MAINT-04] domain cannot import infrastructure', () => {
    expect(violationsFrom('packages/domain/')).toEqual([
      'domain-only-shared-in-tests: packages/domain/src/imports-dexie.test.ts → dexie',
      'domain-only-shared: packages/domain/src/imports-db.ts → @torii/db',
      'domain-only-shared: packages/domain/src/imports-drizzle.ts → drizzle-orm/pg-core',
      'domain-only-shared: packages/domain/src/imports-react.ts → react',
    ]);
  });

  it('[NFR-MAINT-04] db cannot import NestJS or an app', () => {
    expect(violationsFrom('packages/db/')).toEqual([
      'db-no-nestjs-no-apps: packages/db/src/imports-api.ts → @torii/api',
      'db-no-nestjs-no-apps: packages/db/src/imports-nestjs.ts → @nestjs/common',
    ]);
  });

  it('[NFR-MAINT-04] api use cases cannot import infrastructure', () => {
    expect(violationsFrom('apps/api/src/sync/application/')).toEqual([
      'api-application-no-infrastructure: apps/api/src/sync/application/commands/imports-drizzle.ts → drizzle-orm',
      'api-application-no-infrastructure: apps/api/src/sync/application/commands/imports-infrastructure.ts → apps/api/src/sync/infrastructure/adapter.ts',
      'api-application-no-infrastructure: apps/api/src/sync/application/commands/imports-nestjs.ts → @nestjs/common',
    ]);
  });

  it('[NFR-MAINT-04] api modules reach each other only through their public index', () => {
    expect(violationsFrom('apps/api/src/imports/')).toEqual([
      'api-infrastructure-no-other-module-use-cases: apps/api/src/imports/infrastructure/imports-other-module-command.ts → apps/api/src/sync/application/commands/push.ts',
      'api-module-internals: apps/api/src/imports/infrastructure/imports-other-module-command.ts → apps/api/src/sync/application/commands/push.ts',
    ]);
    expect(violationsFrom('apps/api/src/catalog/')).toEqual([
      'api-module-internals: apps/api/src/catalog/imports-other-module-internals.ts → apps/api/src/sync/infrastructure/adapter.ts',
    ]);
  });

  it('[NFR-MAINT-04] jobs cannot import the api app', () => {
    expect(violationsFrom('apps/jobs/src/imports-')).toEqual([
      'jobs-no-apps: apps/jobs/src/imports-api-files.ts → apps/api/src/sync/index.ts',
      'jobs-no-apps: apps/jobs/src/imports-api-package.ts → @torii/api',
    ]);
  });

  it('[NFR-MAINT-04] job use cases cannot import infrastructure', () => {
    expect(violationsFrom('apps/jobs/src/dataset-import/')).toEqual([
      'jobs-application-no-infrastructure: apps/jobs/src/dataset-import/application/imports-db.ts → @torii/db',
    ]);
  });

  it('[NFR-MAINT-04] ui cannot import Dexie or an app', () => {
    expect(violationsFrom('packages/ui/')).toEqual([
      'ui-no-dexie-no-apps: packages/ui/src/imports-dexie.ts → dexie',
    ]);
  });

  it('[NFR-MAINT-04] web cannot import another app or db', () => {
    expect(violationsFrom('apps/web/')).toEqual([
      'web-no-other-app-no-db: apps/web/src/imports-db.ts → @torii/db',
      'web-no-other-app-no-db: apps/web/src/imports-jobs.ts → apps/jobs/src/imports-api-files.ts',
    ]);
  });

  it('[NFR-MAINT-04] every rule has a failing fixture and allowed imports pass', () => {
    const failing = new Set(violations.map((violation) => violation.split(':')[0]));
    expect([...failing].sort()).toEqual(config.forbidden?.map(({ name }) => name).sort());
    expect(violations.filter((violation) => violation.includes('/allowed'))).toEqual([]);
    expect(violations).toHaveLength(21);
  });
});
