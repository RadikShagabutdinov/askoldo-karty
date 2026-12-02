CREATE TABLE "character" (
	"id" uuid PRIMARY KEY NOT NULL,
	"party_id" uuid NOT NULL,
	"number" text NOT NULL,
	"trait1" text DEFAULT '' NOT NULL,
	"trait2" text DEFAULT '' NOT NULL,
	"code_hash" text,
	"code_box" text,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "character_party_number" UNIQUE("party_id","number"),
	CONSTRAINT "character_party_id_id_unique" UNIQUE("party_id","id")
);
--> statement-breakpoint
CREATE TABLE "memory" (
	"id" uuid PRIMARY KEY NOT NULL,
	"character_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"hint" text NOT NULL,
	"body" text NOT NULL,
	"item_number" text,
	"pin_hash" text,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "memory_item_fields" CHECK (("memory"."kind" = 'free' and "memory"."item_number" is null and "memory"."pin_hash" is null) or
    ("memory"."kind" = 'item' and "memory"."item_number" is not null and "memory"."pin_hash" is not null))
);
--> statement-breakpoint
CREATE TABLE "party" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scene_member" (
	"party_id" uuid NOT NULL,
	"scene_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"hint" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "scene_member_scene_id_character_id_pk" PRIMARY KEY("scene_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "scene" (
	"id" uuid PRIMARY KEY NOT NULL,
	"party_id" uuid NOT NULL,
	"name" text NOT NULL,
	"opened_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "scene_party_id_id_unique" UNIQUE("party_id","id")
);
--> statement-breakpoint
ALTER TABLE "character" ADD CONSTRAINT "character_party_id_party_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory" ADD CONSTRAINT "memory_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scene_member" ADD CONSTRAINT "scene_member_party_id_scene_id_scene_party_id_id_fk" FOREIGN KEY ("party_id","scene_id") REFERENCES "public"."scene"("party_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scene_member" ADD CONSTRAINT "scene_member_party_id_character_id_character_party_id_id_fk" FOREIGN KEY ("party_id","character_id") REFERENCES "public"."character"("party_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scene" ADD CONSTRAINT "scene_party_id_party_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;