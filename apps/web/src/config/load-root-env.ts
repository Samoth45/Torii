// Local development (D-46): the variables live in the `.env` of the repo root, and Next.js only reads
// the `.env` files of apps/web. `node --env-file-if-exists` cannot load it: `next dev` passes the
// options of its process to its child server through NODE_OPTIONS, where Node refuses that option.
// Called by next.config.ts in the dev phase only. A variable already set wins, as with --env-file.
import { existsSync } from 'node:fs';

/** Loads the dotenv file at `path` if it exists; returns whether it did. */
export const loadRootEnv = (path: string): boolean => {
  if (!existsSync(path)) return false;
  process.loadEnvFile(path);
  return true;
};
