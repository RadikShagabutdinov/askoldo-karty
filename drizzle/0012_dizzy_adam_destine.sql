ALTER TABLE "memory" DROP CONSTRAINT "memory_confirmation_fields";--> statement-breakpoint
UPDATE "memory" SET "confirmation_prompt" = 'Ты услышал свою песню?' WHERE "kind" = 'music' AND "confirmation_prompt" = '';--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_confirmation_fields" CHECK (("memory"."kind" in ('music', 'confirmation') and length(trim("memory"."confirmation_prompt")) > 0) or
    ("memory"."kind" not in ('music', 'confirmation') and "memory"."confirmation_prompt" = ''));
