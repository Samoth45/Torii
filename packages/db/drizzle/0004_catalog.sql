CREATE TABLE "app"."adult_overrides" (
	"source" text NOT NULL,
	"value" text NOT NULL,
	"classification" text,
	"rule" text NOT NULL,
	"note" text NOT NULL,
	CONSTRAINT "adult_overrides_source_value_pk" PRIMARY KEY("source","value"),
	CONSTRAINT "adult_overrides_classification_check" CHECK ("app"."adult_overrides"."classification" in ('erotica', 'pornographic'))
);
--> statement-breakpoint
CREATE TABLE "app"."anime_dataset_entries" (
	"work_id" uuid PRIMARY KEY NOT NULL,
	"default_title" text NOT NULL,
	"type" text,
	"episodes" integer,
	"status" text,
	"season" text,
	"year" integer,
	"picture_url" text,
	"thumbnail_url" text,
	"duration_seconds" integer,
	"sources" text[] NOT NULL,
	"synonyms" text[] DEFAULT '{}' NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"studios" text[] DEFAULT '{}' NOT NULL,
	"producers" text[] DEFAULT '{}' NOT NULL,
	"related_urls" text[] DEFAULT '{}' NOT NULL,
	"fingerprint" text NOT NULL,
	"release" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."anime_dataset_load_dead" (
	"source" text NOT NULL,
	"raw" text NOT NULL,
	"source_id" text NOT NULL,
	CONSTRAINT "anime_dataset_load_dead_source_raw_pk" PRIMARY KEY("source","raw")
);
--> statement-breakpoint
CREATE TABLE "app"."anime_dataset_load_entries" (
	"line_no" integer PRIMARY KEY NOT NULL,
	"sources" text[] NOT NULL,
	"source_ids" text[] NOT NULL,
	"mal_ids" text[] NOT NULL,
	"fingerprint" text NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."anime_dataset_scores" (
	"work_id" uuid PRIMARY KEY NOT NULL,
	"score" numeric(4, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."anime_title_search" (
	"work_id" uuid NOT NULL,
	"title" text NOT NULL,
	"title_norm" text NOT NULL,
	"is_default" boolean NOT NULL,
	CONSTRAINT "anime_title_search_work_id_title_norm_pk" PRIMARY KEY("work_id","title_norm")
);
--> statement-breakpoint
CREATE TABLE "app"."anime_tmdb_links" (
	"work_id" uuid PRIMARY KEY NOT NULL,
	"tmdb_kind" text NOT NULL,
	"tmdb_id" integer NOT NULL,
	"tmdb_season" integer,
	"tmdb_season_id" integer,
	"episode_offset" integer,
	"origin" text NOT NULL,
	"verified" boolean NOT NULL,
	"mapping_ref" text,
	"checked_at" timestamp with time zone NOT NULL,
	"tmdb_fetched_at" timestamp with time zone,
	CONSTRAINT "anime_tmdb_links_tmdb_kind_check" CHECK ("app"."anime_tmdb_links"."tmdb_kind" in ('tv', 'movie')),
	CONSTRAINT "anime_tmdb_links_origin_check" CHECK ("app"."anime_tmdb_links"."origin" in ('manual', 'wikidata', 'mapping', 'search')),
	CONSTRAINT "anime_tmdb_links_movie_check" CHECK ("app"."anime_tmdb_links"."tmdb_kind" = 'tv' or ("app"."anime_tmdb_links"."tmdb_season" is null and "app"."anime_tmdb_links"."tmdb_season_id" is null and "app"."anime_tmdb_links"."episode_offset" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."catalog_corrections" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."catalog_corrections_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"work_id" uuid NOT NULL,
	"field" text NOT NULL,
	"value" jsonb,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."external_ids" (
	"work_id" uuid NOT NULL,
	"media_type" text NOT NULL,
	"source" text NOT NULL,
	"value" text NOT NULL,
	"origin" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "external_ids_media_type_source_value_key" UNIQUE("media_type","source","value"),
	CONSTRAINT "external_ids_source_check" CHECK ("app"."external_ids"."source" in ('mal', 'anilist', 'anidb', 'kitsu', 'anime_planet', 'anisearch', 'livechart', 'simkl', 'ann', 'animecountdown', 'mangadex', 'mangaupdates', 'wikidata')),
	CONSTRAINT "external_ids_origin_check" CHECK ("app"."external_ids"."origin" in ('dataset', 'mangadex', 'import', 'search', 'manual'))
);
--> statement-breakpoint
CREATE TABLE "app"."job_runs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."job_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"job" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"counters" jsonb DEFAULT '{}' NOT NULL,
	"error" text,
	CONSTRAINT "job_runs_status_check" CHECK ("app"."job_runs"."status" in ('running', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "app"."manga_snapshots" (
	"work_id" uuid PRIMARY KEY NOT NULL,
	"mangadex_id" uuid NOT NULL,
	"default_title" text NOT NULL,
	"titles" jsonb DEFAULT '{}' NOT NULL,
	"cover_file" text,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"chapter_count" integer,
	"status" text,
	"demographic" text,
	"year" integer,
	"mangadex_rating" numeric(4, 2),
	"refreshed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "manga_snapshots_mangadex_id_unique" UNIQUE("mangadex_id")
);
--> statement-breakpoint
CREATE TABLE "app"."media_types" (
	"code" text PRIMARY KEY NOT NULL,
	"unit" text NOT NULL,
	"label_fr" text NOT NULL,
	"label_en" text NOT NULL,
	CONSTRAINT "media_types_unit_check" CHECK ("app"."media_types"."unit" in ('episode', 'chapter', 'volume'))
);
--> statement-breakpoint
CREATE TABLE "app"."tag_classifications" (
	"source" text NOT NULL,
	"tag" text NOT NULL,
	"category" text NOT NULL,
	"adult" text,
	"label_fr" text,
	"label_en" text,
	CONSTRAINT "tag_classifications_source_tag_pk" PRIMARY KEY("source","tag"),
	CONSTRAINT "tag_classifications_source_check" CHECK ("app"."tag_classifications"."source" in ('anime_dataset', 'mangadex')),
	CONSTRAINT "tag_classifications_category_check" CHECK ("app"."tag_classifications"."category" in ('genre', 'theme', 'demographic', 'format', 'other')),
	CONSTRAINT "tag_classifications_adult_check" CHECK ("app"."tag_classifications"."adult" in ('erotica', 'pornographic'))
);
--> statement-breakpoint
CREATE TABLE "app"."tag_corpus" (
	"source" text PRIMARY KEY NOT NULL,
	"work_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."tag_frequencies" (
	"source" text NOT NULL,
	"tag" text NOT NULL,
	"work_count" integer NOT NULL,
	CONSTRAINT "tag_frequencies_source_tag_pk" PRIMARY KEY("source","tag")
);
--> statement-breakpoint
CREATE TABLE "app"."works" (
	"id" uuid PRIMARY KEY NOT NULL,
	"media_type" text NOT NULL,
	"origin" text NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"merged_into" uuid,
	"content_rating" text DEFAULT 'safe' NOT NULL,
	"content_rating_source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "works_origin_check" CHECK ("app"."works"."origin" in ('anime_dataset', 'mangadex')),
	CONSTRAINT "works_state_check" CHECK ("app"."works"."state" in ('active', 'retired', 'merged', 'excluded')),
	CONSTRAINT "works_content_rating_check" CHECK ("app"."works"."content_rating" in ('safe', 'suggestive', 'erotica')),
	CONSTRAINT "works_content_rating_source_check" CHECK ("app"."works"."content_rating_source" in ('tag', 'mal', 'mangadex', 'manual')),
	CONSTRAINT "works_merged_into_check" CHECK (("app"."works"."state" = 'merged') = ("app"."works"."merged_into" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."anime_dataset_entries" ADD CONSTRAINT "anime_dataset_entries_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."works"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."anime_dataset_scores" ADD CONSTRAINT "anime_dataset_scores_work_id_anime_dataset_entries_work_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."anime_dataset_entries"("work_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."anime_title_search" ADD CONSTRAINT "anime_title_search_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."works"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."anime_tmdb_links" ADD CONSTRAINT "anime_tmdb_links_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."works"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."catalog_corrections" ADD CONSTRAINT "catalog_corrections_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."works"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."external_ids" ADD CONSTRAINT "external_ids_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."works"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."external_ids" ADD CONSTRAINT "external_ids_media_type_media_types_code_fk" FOREIGN KEY ("media_type") REFERENCES "app"."media_types"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."manga_snapshots" ADD CONSTRAINT "manga_snapshots_work_id_works_id_fk" FOREIGN KEY ("work_id") REFERENCES "app"."works"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."works" ADD CONSTRAINT "works_media_type_media_types_code_fk" FOREIGN KEY ("media_type") REFERENCES "app"."media_types"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."works" ADD CONSTRAINT "works_merged_into_works_id_fk" FOREIGN KEY ("merged_into") REFERENCES "app"."works"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "anime_dataset_entries_year_season_idx" ON "app"."anime_dataset_entries" USING btree ("year","season");--> statement-breakpoint
CREATE INDEX "anime_dataset_entries_type_idx" ON "app"."anime_dataset_entries" USING btree ("type");--> statement-breakpoint
CREATE INDEX "anime_dataset_entries_status_idx" ON "app"."anime_dataset_entries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "anime_dataset_entries_tags_idx" ON "app"."anime_dataset_entries" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "anime_dataset_entries_studios_idx" ON "app"."anime_dataset_entries" USING gin (app.normalize_array("studios"));--> statement-breakpoint
CREATE INDEX "anime_dataset_load_entries_source_ids_idx" ON "app"."anime_dataset_load_entries" USING gin ("source_ids");--> statement-breakpoint
CREATE INDEX "anime_dataset_scores_score_idx" ON "app"."anime_dataset_scores" USING btree ("score" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "anime_title_trgm" ON "app"."anime_title_search" USING gin ("title_norm" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "anime_title_fts" ON "app"."anime_title_search" USING gin (to_tsvector('simple', "title_norm"));--> statement-breakpoint
CREATE INDEX "anime_tmdb_links_tmdb_kind_tmdb_id_idx" ON "app"."anime_tmdb_links" USING btree ("tmdb_kind","tmdb_id");--> statement-breakpoint
CREATE INDEX "external_ids_work_id_idx" ON "app"."external_ids" USING btree ("work_id");--> statement-breakpoint
CREATE INDEX "job_runs_job_started_at_idx" ON "app"."job_runs" USING btree ("job","started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "manga_snapshots_tags_idx" ON "app"."manga_snapshots" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "works_media_type_state_idx" ON "app"."works" USING btree ("media_type","state");