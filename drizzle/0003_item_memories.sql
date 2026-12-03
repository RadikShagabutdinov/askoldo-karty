ALTER TABLE "memory" ADD COLUMN "opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "pin_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "pin_window_start" timestamp with time zone;