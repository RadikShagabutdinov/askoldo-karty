CREATE TABLE "media_file" (
	"key" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"detached_at" timestamp with time zone,
	"references_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "video_reply" (
	"id" uuid PRIMARY KEY NOT NULL,
	"party_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"run" integer NOT NULL,
	"status" text NOT NULL,
	"source_key" text,
	"file_key" text,
	"duration_ms" integer,
	"error" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"viewed_at" timestamp with time zone,
	CONSTRAINT "video_per_run" UNIQUE("character_id","run"),
	CONSTRAINT "video_status" CHECK ("video_reply"."status" in ('uploading','queued','processing','failed','ready'))
);
--> statement-breakpoint
CREATE TABLE "video_task" (
	"party_id" uuid PRIMARY KEY NOT NULL,
	"scene_id" uuid,
	"enabled" boolean NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"locked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "video_reply" ADD CONSTRAINT "video_reply_party_id_character_id_character_party_id_id_fk" FOREIGN KEY ("party_id","character_id") REFERENCES "public"."character"("party_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_task" ADD CONSTRAINT "video_task_party_id_party_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_task" ADD CONSTRAINT "video_task_scene_id_scene_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scene"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
-- Keep all media links in one place for backfill and for a final check before unlink.
CREATE VIEW media_link AS
  SELECT image_file AS key FROM memory WHERE image_file IS NOT NULL
  UNION ALL SELECT audio_file FROM memory WHERE audio_file IS NOT NULL
  UNION ALL SELECT image_file FROM scene_member WHERE image_file IS NOT NULL
  UNION ALL SELECT file_key FROM video_reply WHERE file_key IS NOT NULL;
--> statement-breakpoint
INSERT INTO media_file (key, references_count)
SELECT key, count(*) FROM media_link GROUP BY key;
--> statement-breakpoint
CREATE FUNCTION track_media_link() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  previous_key text;
  next_key text;
BEGIN
  IF TG_OP <> 'INSERT' THEN previous_key := to_jsonb(OLD) ->> TG_ARGV[0]; END IF;
  IF TG_OP <> 'DELETE' THEN next_key := to_jsonb(NEW) ->> TG_ARGV[0]; END IF;
  IF previous_key IS NOT DISTINCT FROM next_key THEN RETURN NULL; END IF;

  IF previous_key IS NOT NULL THEN
    UPDATE media_file SET
      detached_at = CASE WHEN references_count = 1 THEN clock_timestamp() END,
      references_count = references_count - 1
    WHERE key = previous_key;
  END IF;
  IF next_key IS NOT NULL THEN
    INSERT INTO media_file (key, references_count) VALUES (next_key, 1)
    ON CONFLICT (key) DO UPDATE SET
      references_count = media_file.references_count + 1, detached_at = NULL;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER memory_image_link AFTER INSERT OR UPDATE OF image_file OR DELETE ON memory
FOR EACH ROW EXECUTE FUNCTION track_media_link('image_file');
--> statement-breakpoint
CREATE TRIGGER memory_audio_link AFTER INSERT OR UPDATE OF audio_file OR DELETE ON memory
FOR EACH ROW EXECUTE FUNCTION track_media_link('audio_file');
--> statement-breakpoint
CREATE TRIGGER scene_image_link AFTER INSERT OR UPDATE OF image_file OR DELETE ON scene_member
FOR EACH ROW EXECUTE FUNCTION track_media_link('image_file');
--> statement-breakpoint
CREATE TRIGGER video_file_link AFTER INSERT OR UPDATE OF file_key OR DELETE ON video_reply
FOR EACH ROW EXECUTE FUNCTION track_media_link('file_key');
