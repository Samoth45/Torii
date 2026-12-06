CREATE TABLE "app"."server_errors" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "app"."server_errors_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"code" text NOT NULL,
	"route" text NOT NULL,
	"http_status" integer NOT NULL,
	"trace_id" text,
	"message" text
);
--> statement-breakpoint
CREATE INDEX "server_errors_occurred_at_idx" ON "app"."server_errors" USING btree ("occurred_at");