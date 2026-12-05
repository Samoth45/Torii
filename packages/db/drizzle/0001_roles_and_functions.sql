-- T-106 (specs 2.1, 2.2, 2.3, D-20, D-42): extensions, utility functions, application roles and
-- schema privileges. Written by hand: drizzle-kit does not generate roles or functions.
-- Roles get LOGIN without a password: no secret in a migration. The password is set once per
-- environment by hand (specs 8.4), by `db:local-roles` locally, by `startTestDatabase()` in tests.
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
--> statement-breakpoint
-- Already installed in the `extensions` schema on Supabase.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
--> statement-breakpoint
CREATE FUNCTION app.normalize(t text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, t)) $$;
--> statement-breakpoint
-- Same normalization for each element of a list (dataset studios index, 2.4, V-01).
CREATE FUNCTION app.normalize_array(t text[]) RETURNS text[]
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT array(SELECT app.normalize(x) FROM unnest(t) x) $$;
--> statement-breakpoint
-- Current user, set by the API at the start of each transaction (2.9).
CREATE FUNCTION app.current_app_user() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
-- app_backup comes with the public launch (2.2). No role bypasses RLS.
DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_api', 'app_jobs', 'app_import'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I LOGIN NOINHERIT NOBYPASSRLS', r);
    END IF;
  END LOOP;
END
$$;
--> statement-breakpoint
-- Nothing for anon and authenticated (D-20), nor for PUBLIC, from which they would inherit.
REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
REVOKE ALL ON SCHEMA app FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
-- Migrations tracking (2.10): owner only, created by the migrator before the first migration.
REVOKE ALL ON SCHEMA drizzle FROM PUBLIC, anon, authenticated, app_api, app_jobs, app_import;
--> statement-breakpoint
-- `public` holds the extensions used by app.normalize. Table privileges come with each table.
GRANT USAGE ON SCHEMA public, app TO app_api, app_jobs, app_import;
