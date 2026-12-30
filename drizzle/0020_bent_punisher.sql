ALTER TABLE "character" ADD COLUMN "association_url_1" text;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "association_url_2" text;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "association_version" integer DEFAULT 1 NOT NULL;