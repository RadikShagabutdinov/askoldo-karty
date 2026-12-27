ALTER TABLE "character" ADD COLUMN "base_memory_id" uuid;--> statement-breakpoint
ALTER TABLE "character" ADD COLUMN "base_fixed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "memory" ADD COLUMN "position" integer;--> statement-breakpoint
ALTER TABLE "scene_member" ADD COLUMN "position" integer;--> statement-breakpoint
WITH ordered AS (
  SELECT id, row_number() OVER (PARTITION BY character_id ORDER BY kind, name, id) AS position
  FROM memory
)
UPDATE memory SET position = ordered.position FROM ordered WHERE memory.id = ordered.id;--> statement-breakpoint
WITH ordered AS (
  SELECT member.character_id, member.scene_id,
    (SELECT count(*) FROM memory WHERE character_id = member.character_id)
    + row_number() OVER (PARTITION BY member.character_id ORDER BY scene.position, scene.id) AS position
  FROM scene_member AS member JOIN scene ON scene.id = member.scene_id
)
UPDATE scene_member AS member SET position = ordered.position FROM ordered
WHERE member.character_id = ordered.character_id AND member.scene_id = ordered.scene_id;--> statement-breakpoint
UPDATE character AS person SET base_memory_id = first_free.id, base_fixed = true
FROM (
  SELECT DISTINCT ON (character_id) character_id, id, viewed_at FROM memory
  WHERE kind = 'free' ORDER BY character_id, position
) AS first_free, party
WHERE person.id = first_free.character_id AND person.party_id = party.id
  AND (party.started_at IS NOT NULL OR first_free.viewed_at IS NOT NULL);--> statement-breakpoint
ALTER TABLE "memory" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "scene_member" ALTER COLUMN "position" SET NOT NULL;
