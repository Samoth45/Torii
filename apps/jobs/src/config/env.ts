// Environment of the weekly run (`dataset-import.yml`, specs 9.3). Each task adds the variables it
// uses, here and in .env.example. Errors name the variables, never their values.
import { z } from 'zod';

export const envSchema = z.object({
  /** Role `app_import` through the session pooler, port 5432 (D-42). */
  IMPORT_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Explicit client name sent to GitHub, Wikidata and Anime-Lists (V-03 § 13.2). */
  JOBS_USER_AGENT: z.string().min(1),
  /** Anime-Lists/anime-lists in the anime → TMDB mapping; `disabled` deletes its rows (D-41). */
  TMDB_MAPPING_ANIME_LISTS: z.enum(['enabled', 'disabled']),
  /** `GITHUB_TOKEN` of the workflow, for the release API. Empty counts as absent. */
  GITHUB_TOKEN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(1).optional(),
  ),
});

export type JobsConfig = z.infer<typeof envSchema>;

export class InvalidEnvError extends Error {
  override readonly name = 'InvalidEnvError';

  constructor(readonly variables: readonly string[]) {
    super(`Missing or invalid environment variables: ${variables.join(', ')}`);
  }
}

export const parseEnv = (env: Readonly<Record<string, string | undefined>>): JobsConfig => {
  const parsed = envSchema.safeParse(env);
  if (parsed.success) return parsed.data;
  const variables = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))].sort();
  throw new InvalidEnvError(variables);
};
