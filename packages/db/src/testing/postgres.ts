// Postgres for integration tests (T-105, T-106): one migrated database per test suite, same image
// as docker-compose.yml and Supabase (Postgres 17). Call in beforeAll, stop in afterAll.
import { GenericContainer, Wait } from 'testcontainers';

import { migrateDatabase } from '../migrate.js';
import { APP_ROLES, setLocalRolePasswords } from './roles.js';
import type { AppRole } from './roles.js';

export const POSTGRES_IMAGE = 'supabase/postgres:17.12.0.006';

const PASSWORD = 'postgres';

export interface TestDatabase {
  /** Connection URL of the `postgres` role, as on Supabase. */
  readonly url: string;
  /** Connection URL of an application role (migrated database only). */
  urlFor(role: AppRole): string;
  stop(): Promise<void>;
}

export interface TestDatabaseOptions {
  /** Applies the migrations of `drizzle/` (default), another function, or nothing (`false`). */
  migrate?: false | ((url: string) => Promise<void>);
}

export const startTestDatabase = async (
  options: TestDatabaseOptions = {},
): Promise<TestDatabase> => {
  // Only the password is set: the image initialises its roles (`postgres` included) as its own
  // superuser `supabase_admin`, its default POSTGRES_USER. Forcing POSTGRES_USER breaks that
  // initialisation, which is why @testcontainers/postgresql is not used. The init runs a
  // temporary server on the Unix socket only, so the TCP health check waits for the final one.
  const container = await new GenericContainer(POSTGRES_IMAGE)
    .withEnvironment({ POSTGRES_PASSWORD: PASSWORD })
    .withExposedPorts(5432)
    .withHealthCheck({
      test: ['CMD-SHELL', `PGPASSWORD=${PASSWORD} pg_isready -h localhost -U postgres -d postgres`],
      interval: 1_000,
      timeout: 1_000,
      retries: 120,
    })
    .withWaitStrategy(Wait.forAll([Wait.forHealthCheck(), Wait.forListeningPorts()]))
    .start();
  const address = `${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
  const url = `postgres://postgres:${PASSWORD}@${address}`;
  const migrate = options.migrate ?? ((target: string) => migrateDatabase(target, false));
  try {
    if (migrate) {
      await migrate(url);
      await setLocalRolePasswords(url, false);
    }
  } catch (error) {
    await container.stop();
    throw error;
  }
  return {
    url,
    urlFor: (role) => {
      if (!migrate || !APP_ROLES.includes(role)) throw new Error(`No login for ${role}`);
      return `postgres://${role}:${role}@${address}`;
    },
    stop: async () => void (await container.stop()),
  };
};

export { APP_ROLES } from './roles.js';
export type { AppRole } from './roles.js';
