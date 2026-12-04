LOCK TABLE "party" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
BEGIN
  IF (SELECT count(*) FROM "party") <= 1 THEN
    RETURN;
  END IF;

  IF current_setting('askoldo.remove_test_drafts', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'В базе несколько партий. Сначала подготовьте переход по инструкции в README.';
  END IF;

  IF (
    SELECT array_agg(p.name || ':' || (p.started_at IS NOT NULL)::text || ':' ||
      (SELECT count(*) FROM "character" c WHERE c.party_id = p.id) ORDER BY p.name COLLATE "C")
    FROM "party" p
  ) IS DISTINCT FROM ARRAY['тест:false:18', 'тест2:true:18', 'тест3:false:1'] THEN
    RAISE EXCEPTION 'Состав партий отличается от проверенного. Черновики сохранены.';
  END IF;

  DELETE FROM "scene_member" WHERE party_id IN (SELECT id FROM "party" WHERE name IN ('тест', 'тест3'));
  DELETE FROM "scene" WHERE party_id IN (SELECT id FROM "party" WHERE name IN ('тест', 'тест3'));
  DELETE FROM "player_attempt" WHERE party_id IN (SELECT id FROM "party" WHERE name IN ('тест', 'тест3'));
  DELETE FROM "player_session" WHERE character_id IN (
    SELECT c.id FROM "character" c JOIN "party" p ON p.id = c.party_id WHERE p.name IN ('тест', 'тест3')
  );
  DELETE FROM "memory" WHERE character_id IN (
    SELECT c.id FROM "character" c JOIN "party" p ON p.id = c.party_id WHERE p.name IN ('тест', 'тест3')
  );
  DELETE FROM "character" WHERE party_id IN (SELECT id FROM "party" WHERE name IN ('тест', 'тест3'));
  DELETE FROM "party" WHERE name IN ('тест', 'тест3');
END $$;
--> statement-breakpoint
INSERT INTO "party" (id, name)
SELECT gen_random_uuid(), 'тест2' WHERE NOT EXISTS (SELECT FROM "party");
--> statement-breakpoint
CREATE UNIQUE INDEX "single_party" ON "party" USING btree ((true));
