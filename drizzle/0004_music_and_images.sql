ALTER TABLE "memory" DROP CONSTRAINT "memory_item_fields";--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "image_file" text;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "audio_file" text;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "track_url" text;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "trait_slot" integer;--> statement-breakpoint
ALTER TABLE "scene_member" ADD COLUMN "image_file" text;--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_character_trait" UNIQUE("character_id","trait_slot");--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_music_fields" CHECK (("memory"."kind" = 'music' and "memory"."trait_slot" is not null and "memory"."trait_slot" in (1, 2)) or
    ("memory"."kind" <> 'music' and "memory"."trait_slot" is null and "memory"."track_url" is null and "memory"."audio_file" is null));--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_item_fields" CHECK (("memory"."kind" in ('free', 'music') and "memory"."item_number" is null and "memory"."pin_hash" is null) or
    ("memory"."kind" = 'item' and "memory"."item_number" is not null and "memory"."pin_hash" is not null));