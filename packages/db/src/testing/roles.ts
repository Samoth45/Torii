// Development passwords of the application roles (T-106): the role name, on a database of this
// machine only (Docker, Testcontainers). Other environments get theirs by hand (specs 8.4).
import postgres from 'postgres';

import { sslFor } from '../ssl.js';

export const APP_ROLES = ['app_api', 'app_jobs', 'app_import'] as const;

export type AppRole = (typeof APP_ROLES)[number];

/** `url` is the owner role (`postgres`) of a migrated local database. */
export const setLocalRolePasswords = async (url: string): Promise<void> => {
  if (sslFor(url) !== false)
    throw new Error('Local role passwords only go to a database on this machine');
  const client = postgres(url, { max: 1, ssl: false, onnotice: () => {} });
  try {
    for (const role of APP_ROLES) {
      await client.unsafe(`alter role ${role} password '${role}'`);
    }
  } finally {
    await client.end({ timeout: 5 });
  }
};
