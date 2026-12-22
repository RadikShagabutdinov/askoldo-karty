ALTER TABLE "memory" DROP CONSTRAINT "memory_item_fields";--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "last_memory_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "confirmation_prompt" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "player_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scene_member" ADD COLUMN "opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_confirmation_fields" CHECK (("memory"."kind" = 'confirmation' and length(trim("memory"."confirmation_prompt")) > 0) or
    ("memory"."kind" <> 'confirmation' and "memory"."confirmation_prompt" = ''));--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_item_fields" CHECK (("memory"."kind" in ('free', 'music', 'confirmation') and "memory"."item_number" is null and "memory"."pin_hash" is null) or
    ("memory"."kind" = 'item' and "memory"."item_number" is not null and "memory"."pin_hash" is not null));--> statement-breakpoint
UPDATE "memory"
SET "player_opened_at" = CASE WHEN "kind" = 'item' THEN "opened_at" ELSE "viewed_at" END
WHERE ("kind" = 'item' AND "opened_at" IS NOT NULL)
   OR ("kind" = 'free' AND "viewed_at" IS NOT NULL)
   OR ("kind" = 'music' AND "opened_at" IS NOT NULL AND "viewed_at" IS NOT NULL);--> statement-breakpoint
UPDATE "scene_member" AS member
SET "opened_at" = member."viewed_at"
FROM "scene" AS scene
WHERE scene."id" = member."scene_id" AND scene."opened_at" IS NOT NULL AND member."viewed_at" IS NOT NULL;--> statement-breakpoint
UPDATE "character" AS person
SET "last_memory_opened_at" = (
  SELECT max(opening."opened_at")
  FROM (
    SELECT "player_opened_at" AS "opened_at" FROM "memory" WHERE "character_id" = person."id"
    UNION ALL
    SELECT "opened_at" FROM "scene_member" WHERE "character_id" = person."id"
  ) AS opening
);
