CREATE TABLE "fan_bests" (
	"key" "bytea" NOT NULL,
	"board" text NOT NULL,
	"score" integer NOT NULL,
	"accuracy" double precision NOT NULL,
	"fc" boolean NOT NULL,
	"played" bigint NOT NULL,
	"created" bigint NOT NULL,
	"sha256" text NOT NULL,
	CONSTRAINT "fan_bests_key_board_pk" PRIMARY KEY("key","board")
);
--> statement-breakpoint
CREATE TABLE "fan_charts" (
	"hash" text PRIMARY KEY NOT NULL,
	"board" text NOT NULL,
	"site" text NOT NULL,
	"chart" text NOT NULL,
	"title" text NOT NULL,
	"composer" text NOT NULL,
	"charter" text NOT NULL,
	"level" text NOT NULL,
	"difficulty" double precision NOT NULL,
	"cover" text NOT NULL,
	"fold" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fan_replays" (
	"sha256" text PRIMARY KEY NOT NULL,
	"play" text,
	"key" "bytea" NOT NULL,
	"hash" text NOT NULL,
	"score" integer NOT NULL,
	"header" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"created" bigint NOT NULL,
	"timing" double precision,
	CONSTRAINT "fan_replays_play_unique" UNIQUE("play")
);
--> statement-breakpoint
ALTER TABLE "fan_bests" ADD CONSTRAINT "fan_bests_key_players_key_fk" FOREIGN KEY ("key") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fan_bests" ADD CONSTRAINT "fan_bests_sha256_fan_replays_sha256_fk" FOREIGN KEY ("sha256") REFERENCES "public"."fan_replays"("sha256") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fan_replays" ADD CONSTRAINT "fan_replays_key_players_key_fk" FOREIGN KEY ("key") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fan_bests_board_score_played_created_index" ON "fan_bests" USING btree ("board","score" DESC NULLS LAST,"played","created");--> statement-breakpoint
CREATE INDEX "fan_charts_board_created_index" ON "fan_charts" USING btree ("board","created");--> statement-breakpoint
CREATE INDEX "fan_replays_created_index" ON "fan_replays" USING btree ("created") WHERE "fan_replays"."status" = 'pending';