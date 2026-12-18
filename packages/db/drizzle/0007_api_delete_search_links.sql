-- T-308 (specs 2.2, 2.4, D-41): the revalidation deletes a `search` row whose TMDB record no
-- longer exists (404). The API deletes `search` rows only: a `wikidata`, `mapping` or `manual`
-- row is kept, the source decides, and only its season conversion is reset.
GRANT DELETE ON app.anime_tmdb_links TO app_api;
--> statement-breakpoint
CREATE POLICY api_delete_search ON app.anime_tmdb_links FOR DELETE TO app_api
  USING (origin = 'search');
