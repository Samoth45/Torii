// Environment of apps/api, validated before NestJS starts (specs 6.3, 9.2). Each task adds the
// variables it uses, here and in .env.example. Errors name the variables, never their values.
import { z } from 'zod';

const postgresUrl = z.url({ protocol: /^postgres(ql)?$/ });
const nonEmpty = z.string().min(1);

export const envSchema = z.object({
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
  /** Port of `node dist/main.js` (`pnpm dev`: 4000). */
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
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
