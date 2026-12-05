// Dependency rules between layers (ADR-027, NFR-MAINT-04, specs 6.2), checked by dependency-cruiser
// in `pnpm lint`. Paths are relative to the monorepo root. Every rule has a violation fixture in
// `dependency-cruiser/fixtures/` (same layout as the repo) and a test in `src/dependency-cruiser.test.ts`.

/** Escapes a string for use inside a regular expression. */
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Matches an npm package or scope, resolved (`…/node_modules/name/…`) or not (`name`, `name/sub`).
 * @param {string} name package name (`zod`) or scope ending with a slash (`@nestjs/`)
 */
const npm = (name) => {
  const body = escape(name.endsWith('/') ? name.slice(0, -1) : name);
  return `(^|/)node_modules/${body}/|^${body}(/|$)`;
};

/**
 * Matches a workspace package, through its folder or its `@torii/<name>` import.
 * @param {string} folder `packages/db`, `apps/api`…
 */
const workspace = (folder) => {
  const name = folder.split('/')[1];
  return `^${escape(folder)}/|${npm(`@torii/${name}`)}`;
};

const anyOf = (...patterns) => patterns.map((pattern) => `(${pattern})`).join('|');

const TEST_FILE = '\\.test\\.tsx?$';
const NESTJS = npm('@nestjs/');
const DRIZZLE = npm('drizzle-orm');
const REDIS = anyOf(npm('@upstash/'), npm('ioredis'), npm('redis'));
const HTTP_CLIENTS = anyOf(
  npm('undici'),
  npm('axios'),
  npm('got'),
  npm('ky'),
  npm('node-fetch'),
  '^(node:)?https?$',
);
const VITEST = npm('vitest');

/**
 * A package that may import only its own files and the listed targets. Its tests may also
 * import Vitest. Node built-ins count as imports (these packages also run in the browser).
 */
const allowOnly = (name, comment, folder, allowed) => [
  {
    name,
    comment,
    severity: 'error',
    from: { path: `^${escape(folder)}/src/`, pathNot: TEST_FILE },
    to: { pathNot: anyOf(`^${escape(folder)}/`, ...allowed) },
  },
  {
    name: `${name}-in-tests`,
    comment: `${comment} Tests may also import Vitest.`,
    severity: 'error',
    from: { path: `^${escape(folder)}/src/.*${TEST_FILE}` },
    to: { pathNot: anyOf(`^${escape(folder)}/`, VITEST, ...allowed) },
  },
];

/** @type {import('dependency-cruiser').IForbiddenRuleType[]} */
const forbidden = [
  ...allowOnly(
    'shared-only-zod',
    'packages/shared imports only zod (specs 6.2).',
    'packages/shared',
    [npm('zod')],
  ),
  ...allowOnly(
    'domain-only-shared',
    'packages/domain is pure and imports only packages/shared: no NestJS, Drizzle, Redis, HTTP client, Dexie or React (ADR-027, specs 6.2).',
    'packages/domain',
    [workspace('packages/shared')],
  ),
  {
    name: 'db-no-nestjs-no-apps',
    comment: 'packages/db imports neither NestJS nor an app (ADR-027, specs 6.2).',
    severity: 'error',
    from: { path: '^packages/db/' },
    to: { path: anyOf(NESTJS, '^apps/', npm('@torii/api'), npm('@torii/web'), npm('@torii/jobs')) },
  },
  {
    name: 'api-application-no-infrastructure',
    comment:
      'API use cases (application/) import neither NestJS, Drizzle, packages/db, Redis, HTTP clients nor infrastructure/ (ADR-027, specs 6.2).',
    severity: 'error',
    from: { path: '^apps/api/src/[^/]+/application/' },
    to: {
      path: anyOf(
        NESTJS,
        DRIZZLE,
        workspace('packages/db'),
        REDIS,
        HTTP_CLIENTS,
        '/infrastructure/',
      ),
    },
  },
  {
    name: 'api-infrastructure-no-other-module-use-cases',
    comment:
      "API adapters (infrastructure/) never import another module's commands or queries (specs 6.2).",
    severity: 'error',
    from: { path: '^apps/api/src/([^/]+)/infrastructure/' },
    to: {
      path: '^apps/api/src/[^/]+/application/(commands|queries)/',
      pathNot: '^apps/api/src/$1/',
    },
  },
  {
    name: 'api-module-internals',
    comment:
      'An API module reaches another module only through its public index.ts, or common/ (specs 6.2).',
    severity: 'error',
    from: { path: '^apps/api/src/([^/]+)/', pathNot: '^apps/api/src/common/' },
    to: {
      path: '^apps/api/src/[^/]+/',
      pathNot: anyOf(
        '^apps/api/src/$1/',
        '^apps/api/src/common/',
        '^apps/api/src/[^/]+/index\\.ts$',
      ),
    },
  },
  {
    name: 'jobs-no-apps',
    comment: 'apps/jobs never imports another app or NestJS (ADR-027, D-30, specs 6.2).',
    severity: 'error',
    from: { path: '^apps/jobs/' },
    to: { path: anyOf('^apps/(?!jobs/)', npm('@torii/api'), npm('@torii/web'), NESTJS) },
  },
  {
    name: 'jobs-application-no-infrastructure',
    comment:
      'Job use cases (application/) import neither Drizzle, packages/db, HTTP clients nor infrastructure/ (specs 6.2).',
    severity: 'error',
    from: { path: '^apps/jobs/(src/)?[^/]+/application/' },
    to: { path: anyOf(DRIZZLE, workspace('packages/db'), HTTP_CLIENTS, '/infrastructure/') },
  },
  {
    name: 'ui-no-dexie-no-apps',
    comment: 'packages/ui imports neither Dexie nor an app (specs 6.2).',
    severity: 'error',
    from: { path: '^packages/ui/' },
    to: {
      path: anyOf(npm('dexie'), '^apps/', npm('@torii/api'), npm('@torii/web'), npm('@torii/jobs')),
    },
  },
  {
    name: 'web-no-other-app-no-db',
    comment: 'apps/web imports neither another app nor packages/db (specs 6.2).',
    severity: 'error',
    from: { path: '^apps/web/' },
    to: {
      path: anyOf(
        '^apps/(?!web/)',
        npm('@torii/api'),
        npm('@torii/jobs'),
        workspace('packages/db'),
      ),
    },
  },
];

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden,
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: anyOf(
        '(^|/)node_modules/',
        '(^|/)dist/',
        '(^|/)coverage/',
        '(^|/)\\.turbo/',
        '(^|/)\\.next/',
        '^packages/config/dependency-cruiser/fixtures/',
      ),
    },
    // Type-only imports count too: a type import from Drizzle still couples the layer to it.
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'default'],
      extensions: ['.ts', '.tsx', '.d.ts', '.js', '.mjs', '.cjs', '.json'],
    },
  },
};
