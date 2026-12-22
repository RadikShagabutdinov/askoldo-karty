ALTER TABLE "scene" ADD COLUMN "position" integer;
--> statement-breakpoint
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY party_id ORDER BY name, id) AS position
  FROM "scene"
)
UPDATE "scene" SET "position" = ranked.position
FROM ranked WHERE "scene".id = ranked.id;
--> statement-breakpoint
ALTER TABLE "scene" ALTER COLUMN "position" SET NOT NULL;
