// Server environment of apps/web (specs 9.1), read by proxy.ts and the cover relay route, and
// checked at server start (instrumentation.ts). Errors name the variables, never their values.
// Each task adds the variables it uses, here and in .env.example.
import { z } from 'zod';

const secret = z.string().min(32);

const serverEnvSchema = z
  .object({
    APP_ENV: z.enum(['dev', 'ci', 'preview', 'staging', 'prod']),
    /** Destination of proxy.ts (D-02). */
    API_ORIGIN: z.url({ protocol: /^https?$/ }),
    PROXY_SECRET: secret,
    /** Same value as the API: signature of the cover relay URLs (D-45). */
    IMAGE_PROXY_SECRET: secret,
    /** Only outgoing header of the cover relay (D-45). Absent in CI, where no cover is fetched. */
    MANGADEX_USER_AGENT: z.string().min(1).optional(),
    /** DSN of the Sentry project `web`, EU region only (D-43). Absent: Sentry off. */
    NEXT_PUBLIC_SENTRY_DSN: z
      .url({ protocol: /^https$/, hostname: /\.ingest\.de\.sentry\.io$/ })
      .optional(),
    /** Automation token of the staging API project (D-28): staging and previews only. */
    VERCEL_PROTECTION_BYPASS: z.string().min(1).optional(),
  })
  .superRefine((env, context) => {
    const needsBypass = env.APP_ENV === 'staging' || env.APP_ENV === 'preview';
    if (needsBypass && env.VERCEL_PROTECTION_BYPASS === undefined) {
      context.addIssue({ code: 'custom', path: ['VERCEL_PROTECTION_BYPASS'], message: 'required' });
    }
    if (env.APP_ENV !== 'ci' && env.MANGADEX_USER_AGENT === undefined) {
      context.addIssue({ code: 'custom', path: ['MANGADEX_USER_AGENT'], message: 'required' });
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class InvalidEnvError extends Error {
  override readonly name = 'InvalidEnvError';

  constructor(readonly variables: readonly string[]) {
    super(`Missing or invalid environment variables: ${variables.join(', ')}`);
  }
}

/** Empty values count as absent, as an empty line `NAME=` of a .env file. */
const withoutEmpty = (env: Readonly<Record<string, string | undefined>>) =>
  Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== undefined && value !== ''),
  );

export const parseServerEnv = (env: Readonly<Record<string, string | undefined>>): ServerEnv => {
  const parsed = serverEnvSchema.safeParse(withoutEmpty(env));
  if (parsed.success) return parsed.data;
  const variables = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))].sort();
  throw new InvalidEnvError(variables);
};

/** Parsed at each call: a few variables, and tests can change them. */
export const serverEnv = (): ServerEnv => parseServerEnv(process.env);
