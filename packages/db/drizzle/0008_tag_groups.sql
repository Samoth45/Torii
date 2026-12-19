ALTER TABLE "app"."tag_classifications" ADD COLUMN "group_key" text;--> statement-breakpoint
ALTER TABLE "app"."tag_classifications" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."tag_classifications" ADD COLUMN "exclude_only" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "tag_classifications_source_group_key_idx" ON "app"."tag_classifications" USING btree ("source","group_key");