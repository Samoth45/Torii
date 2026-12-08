-- T-301 (specs 2.2, 2.4, 2.7, D-29, D-41): what drizzle-kit does not generate for the catalog.
-- Work tables `unlogged`, reference media types, privileges per role, RLS of works and
-- anime_tmdb_links. Dataset and work tables are written by app_import only (ADR-016).

-- Import work tables (D-29): emptied at the start and end of each import, never in the WAL.
ALTER TABLE app.anime_dataset_load_entries SET UNLOGGED;
--> statement-breakpoint
ALTER TABLE app.anime_dataset_load_dead SET UNLOGGED;
--> statement-breakpoint
-- Reference data (CAT-09): adding a type is one row here, the progression unit comes with it.
INSERT INTO app.media_types (code, unit, label_fr, label_en) VALUES
  ('anime', 'episode', 'Anime', 'Anime'),
  ('manga', 'chapter', 'Manga', 'Manga');
--> statement-breakpoint
-- app_api: reads the catalog, never the work tables (2.2).
GRANT SELECT ON
  app.media_types, app.works, app.anime_dataset_entries, app.anime_dataset_scores,
  app.anime_title_search, app.tag_classifications, app.tag_frequencies, app.tag_corpus,
  app.adult_overrides, app.manga_snapshots, app.external_ids, app.anime_tmdb_links,
  app.catalog_corrections
TO app_api;
--> statement-breakpoint
-- app_api writes manga (works under RLS), their snapshots and ids, and TMDB links under RLS.
GRANT INSERT, UPDATE ON app.works, app.manga_snapshots, app.external_ids, app.anime_tmdb_links TO app_api;
--> statement-breakpoint
-- app_jobs: cleanup of snapshots, purge of TMDB information (8.2, V-09), its own job runs.
GRANT SELECT ON app.works TO app_jobs;
--> statement-breakpoint
GRANT SELECT, DELETE ON app.manga_snapshots TO app_jobs;
--> statement-breakpoint
GRANT SELECT, UPDATE, DELETE ON app.anime_tmdb_links TO app_jobs;
--> statement-breakpoint
-- SELECT is needed by `update … where` and `returning`.
GRANT SELECT, INSERT, UPDATE, DELETE ON app.job_runs TO app_jobs;
--> statement-breakpoint
-- app_import: the only writer of the dataset and work tables; works are never deleted (SRC-01).
GRANT SELECT ON app.media_types, app.catalog_corrections TO app_import;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON app.works, app.job_runs TO app_import;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  app.anime_dataset_entries, app.anime_dataset_scores, app.anime_title_search,
  app.tag_classifications, app.tag_frequencies, app.tag_corpus, app.adult_overrides,
  app.external_ids, app.anime_tmdb_links
TO app_import;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON
  app.anime_dataset_load_entries, app.anime_dataset_load_dead
TO app_import;
--> statement-breakpoint
-- works (2.4): the API creates and changes manga only (J3-4); app_import is not limited.
ALTER TABLE app.works ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY read_all ON app.works FOR SELECT TO app_api USING (true);
--> statement-breakpoint
CREATE POLICY write_manga ON app.works FOR INSERT TO app_api WITH CHECK (origin = 'mangadex');
--> statement-breakpoint
CREATE POLICY update_manga ON app.works FOR UPDATE TO app_api
  USING (origin = 'mangadex') WITH CHECK (origin = 'mangadex');
--> statement-breakpoint
CREATE POLICY import_all ON app.works TO app_import USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY jobs_read ON app.works FOR SELECT TO app_jobs USING (true);
--> statement-breakpoint
-- anime_tmdb_links (2.2, D-41): the API writes `search` rows, and on any other row only the season
-- conversion (`tmdb_season`, `tmdb_fetched_at`), which the trigger below enforces column by column.
ALTER TABLE app.anime_tmdb_links ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY api_read ON app.anime_tmdb_links FOR SELECT TO app_api USING (true);
--> statement-breakpoint
CREATE POLICY api_insert_search ON app.anime_tmdb_links FOR INSERT TO app_api
  WITH CHECK (origin = 'search');
--> statement-breakpoint
CREATE POLICY api_update_search ON app.anime_tmdb_links FOR UPDATE TO app_api
  USING (origin = 'search') WITH CHECK (origin = 'search');
--> statement-breakpoint
CREATE POLICY api_convert_season ON app.anime_tmdb_links FOR UPDATE TO app_api
  USING (origin <> 'search') WITH CHECK (origin <> 'search');
--> statement-breakpoint
-- The import writes `wikidata` and `mapping` rows; one may replace a `search` row, never a
-- `manual` one (priority manual > wikidata > mapping > search).
CREATE POLICY import_read ON app.anime_tmdb_links FOR SELECT TO app_import USING (true);
--> statement-breakpoint
CREATE POLICY import_insert ON app.anime_tmdb_links FOR INSERT TO app_import
  WITH CHECK (origin IN ('wikidata', 'mapping'));
--> statement-breakpoint
CREATE POLICY import_update ON app.anime_tmdb_links FOR UPDATE TO app_import
  USING (origin <> 'manual') WITH CHECK (origin IN ('wikidata', 'mapping'));
--> statement-breakpoint
CREATE POLICY import_delete ON app.anime_tmdb_links FOR DELETE TO app_import
  USING (origin IN ('wikidata', 'mapping'));
--> statement-breakpoint
CREATE POLICY maintenance ON app.anime_tmdb_links TO app_jobs USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE FUNCTION app.guard_api_tmdb_link_update() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF current_user = 'app_api' AND (
    new.origin IS DISTINCT FROM old.origin
    OR (old.origin <> 'search' AND (
      new.work_id, new.tmdb_kind, new.tmdb_id, new.tmdb_season_id, new.episode_offset,
      new.verified, new.mapping_ref, new.checked_at
    ) IS DISTINCT FROM (
      old.work_id, old.tmdb_kind, old.tmdb_id, old.tmdb_season_id, old.episode_offset,
      old.verified, old.mapping_ref, old.checked_at
    ))
  ) THEN
    RAISE EXCEPTION 'app_api may only convert the season of a % row', old.origin
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN new;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.guard_api_tmdb_link_update() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER guard_api_update BEFORE UPDATE ON app.anime_tmdb_links
  FOR EACH ROW EXECUTE FUNCTION app.guard_api_tmdb_link_update();
