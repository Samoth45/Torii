// Environment of apps/api, validated before NestJS starts (specs 6.3, 9.2). Each task adds the
// variables it uses, here and in .env.example. Errors name the variables, never their values.
import { z } from 'zod';

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const nonEmpty = z.string().min(1);
/** Shared secrets: at least 32 characters (`openssl rand -base64 32`). */
const secret = z.string().min(32);

export const envSchema = z
  .object({
    APP_ENV: z.enum(['dev', 'ci', 'staging', 'prod']),
    APP_ORIGIN: z.url({ protocol: /^https?$/ }),
    /** Role app_api, transaction pooler in staging and production (D-42). */
    DATABASE_URL: postgresUrl,
    /** Role app_jobs (cleanup). */
    JOBS_DATABASE_URL: postgresUrl,
    UPSTASH_REDIS_REST_URL: z.url({ protocol: /^https?$/ }),
    UPSTASH_REDIS_REST_TOKEN: nonEmpty,
    /** Key prefix of the environment (`dev`, `ci`, `staging`, `prod`): one Upstash database for all. */
    REDIS_PREFIX: nonEmpty,
    /** Added by the front proxy to every `/api/*` request (D-02): required on every route but `/internal/*`. */
    PROXY_SECRET: secret,
    /** `Authorization: Bearer` of the Vercel cron on `/api/internal/*` (D-02, ADR-024). */
    CRON_SECRET: secret,
    /** Key of the HMAC that hashes the visitor IP in rate-limit keys (specs 4.4, ADR-009). */
    RATE_LIMIT_SALT: secret,
    /**
     * `x-diagnostics-token` of `GET /api/diagnostics/client-ip` (D-47): staging and CI secret, never
     * set in production, where the route is not even registered. Empty counts as absent.
     */
    DIAGNOSTICS_TOKEN: z.preprocess(
      (value) => (value === '' ? undefined : value),
      secret.optional(),
    ),
    /** DSN of the Sentry project `api`, EU region (ADR-024, specs 9.2). Empty in dev and CI: Sentry off. */
    SENTRY_DSN: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.url({ protocol: /^https$/, hostname: /\.ingest\.de\.sentry\.io$/ }).optional(),
    ),
    /** Port of `node dist/main.js` (`pnpm dev`: 4000). */
    PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
    /** `fixtures`: recorded responses, never a real source (mandatory in CI, NFR-MAINT-02). */
    SOURCES_MODE: z.enum(['live', 'fixtures']),
    /** Key of the cover relay URL signature (D-45), same value as in apps/web. */
    IMAGE_PROXY_SECRET: secret,
    /** `User-Agent` of every MangaDex call (V-02): required everywhere but in CI (fixtures). */
    MANGADEX_USER_AGENT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      nonEmpty.optional(),
    ),
    /** Anime enrichment (SRC-04, ADR-029): `disabled` leaves its blocks null, nothing else changes. */
    SOURCE_JIKAN: z.enum(['enabled', 'disabled']).default('enabled'),
    /**
     * Instance of the Jikan v4 contract (Tenrai API, `https://api.tenrai.org/v1`, ADR-029). Required
     * when the source is called for real (`live` and `enabled`); in `fixtures` mode the recorded
     * Tenrai responses answer.
     */
    JIKAN_BASE_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.url({ protocol: /^https$/ }).optional(),
    ),
    /**
     * TMDB synopsis, banner and platforms (SRC-04, T-308): `disabled` leaves them out, availability
     * is then unknown.
     */
    SOURCE_TMDB: z.enum(['enabled', 'disabled']).default('enabled'),
    /**
     * TMDB API read access token (V-09 § 3.6), sent as a Bearer header. Required when TMDB is called
     * for real (`live` and `enabled`); in `fixtures` mode the recorded responses answer.
     */
    TMDB_API_TOKEN: z.preprocess(
      (value) => (value === '' ? undefined : value),
      nonEmpty.optional(),
    ),
  })
  .superRefine((env, context) => {
    if (env.APP_ENV !== 'ci' && env.MANGADEX_USER_AGENT === undefined) {
      context.addIssue({ code: 'custom', path: ['MANGADEX_USER_AGENT'], message: 'required' });
    }
    if (
      env.SOURCES_MODE === 'live' &&
      env.SOURCE_JIKAN === 'enabled' &&
      env.JIKAN_BASE_URL === undefined
    ) {
      context.addIssue({ code: 'custom', path: ['JIKAN_BASE_URL'], message: 'required' });
    }
    if (
      env.SOURCES_MODE === 'live' &&
      env.SOURCE_TMDB === 'enabled' &&
      env.TMDB_API_TOKEN === undefined
    ) {
      context.addIssue({ code: 'custom', path: ['TMDB_API_TOKEN'], message: 'required' });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

export class InvalidEnvError extends Error {
  override readonly name = 'InvalidEnvError';

  constructor(readonly variables: readonly string[]) {
    super(`Missing or invalid environment variables: ${variables.join(', ')}`);
  }
}

/** Throws InvalidEnvError when a variable is missing or invalid: the API must not start. */
export const parseEnv = (env: Readonly<Record<string, string | undefined>>): AppConfig => {
  const parsed = envSchema.safeParse(env);
  if (parsed.success) return parsed.data;
  const variables = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))].sort();
  throw new InvalidEnvError(variables);
};
