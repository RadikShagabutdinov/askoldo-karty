ALTER TABLE "memory" DROP CONSTRAINT "memory_item_fields";--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "pin_box" text;--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_item_fields" CHECK (("memory"."kind" in ('free', 'music', 'confirmation') and "memory"."item_number" is null and "memory"."pin_hash" is null and "memory"."pin_box" is null) or
    ("memory"."kind" = 'item' and "memory"."item_number" is not null and "memory"."pin_hash" is not null));