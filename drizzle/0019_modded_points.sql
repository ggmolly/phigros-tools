CREATE TABLE "fan_modded" (
	"key" "bytea" NOT NULL,
	"board" text NOT NULL,
	"mods" integer NOT NULL,
	"factor" double precision NOT NULL,
	"score" integer NOT NULL,
	"accuracy" double precision NOT NULL,
	"fc" boolean NOT NULL,
	"played" bigint NOT NULL,
	"created" bigint NOT NULL,
	"sha256" text NOT NULL,
	CONSTRAINT "fan_modded_key_board_mods_pk" PRIMARY KEY("key","board","mods")
);
--> statement-breakpoint
ALTER TABLE "modded" ADD COLUMN "factor" double precision;--> statement-breakpoint
ALTER TABLE "fan_modded" ADD CONSTRAINT "fan_modded_key_players_key_fk" FOREIGN KEY ("key") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fan_modded" ADD CONSTRAINT "fan_modded_sha256_fan_replays_sha256_fk" FOREIGN KEY ("sha256") REFERENCES "public"."fan_replays"("sha256") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fan_modded_board_score_played_created_index" ON "fan_modded" USING btree ("board","score" DESC NULLS LAST,"played","created");