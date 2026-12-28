ALTER TABLE "party" ADD COLUMN "pause_minutes" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "character" DROP COLUMN "pause_ends_at";--> statement-breakpoint
ALTER TABLE "party" ADD CONSTRAINT "party_pause_minutes" CHECK ("party"."pause_minutes" between 0 and 60);