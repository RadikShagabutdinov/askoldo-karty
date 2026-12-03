CREATE TABLE "player_attempt" (
	"party_id" uuid NOT NULL,
	"number" text NOT NULL,
	"attempts" integer NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_attempt_party_id_number_pk" PRIMARY KEY("party_id","number")
);
--> statement-breakpoint
CREATE TABLE "player_session" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"character_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "party" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scene_member" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "player_attempt" ADD CONSTRAINT "player_attempt_party_id_party_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."party"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_session" ADD CONSTRAINT "player_session_character_id_character_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."character"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_attempt_window" ON "player_attempt" USING btree ("window_start");--> statement-breakpoint
CREATE INDEX "player_session_expiry" ON "player_session" USING btree ("expires_at");