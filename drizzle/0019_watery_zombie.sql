ALTER TABLE "video_task" ADD COLUMN "legacy_scene_id" uuid;--> statement-breakpoint
ALTER TABLE "video_task" ADD COLUMN "manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "video_task" ADD CONSTRAINT "video_task_legacy_scene_id_scene_id_fk" FOREIGN KEY ("legacy_scene_id") REFERENCES "public"."scene"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
UPDATE video_task AS task SET legacy_scene_id = scene.id
FROM scene WHERE task.scene_id = scene.id AND task.party_id = scene.party_id
  AND trim(scene.name) = trim(task.title) AND trim(task.title) <> '';
--> statement-breakpoint
UPDATE video_task SET scene_id = NULL, locked = false WHERE NOT locked OR NOT enabled;
--> statement-breakpoint
INSERT INTO video_task (party_id, enabled, title, body)
SELECT id, true, 'Дополнительное воспоминание', 'Что вы хотите запомнить об этой встрече?'
FROM party ON CONFLICT (party_id) DO NOTHING;
