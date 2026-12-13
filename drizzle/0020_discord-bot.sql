CREATE TABLE "discord_codes" (
	"code" text PRIMARY KEY NOT NULL,
	"discord" text NOT NULL,
	"name" text NOT NULL,
	"avatar" text,
	"token" text NOT NULL,
	"locale" text NOT NULL,
	"expires" bigint NOT NULL,
	CONSTRAINT "discord_codes_discord_unique" UNIQUE("discord")
);
--> statement-breakpoint
CREATE TABLE "discord_guilds" (
	"guild" text NOT NULL,
	"discord" text NOT NULL,
	"seen" bigint NOT NULL,
	CONSTRAINT "discord_guilds_guild_discord_pk" PRIMARY KEY("guild","discord")
);
--> statement-breakpoint
CREATE TABLE "discord_users" (
	"id" text PRIMARY KEY NOT NULL,
	"player" "bytea",
	"name" text NOT NULL,
	"settings" jsonb NOT NULL,
	"linked" bigint,
	CONSTRAINT "discord_users_player_unique" UNIQUE("player")
);
--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "accuracy" double precision;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "was" integer;--> statement-breakpoint
ALTER TABLE "activity" ADD COLUMN "was_accuracy" double precision;--> statement-breakpoint
ALTER TABLE "fan_replays" ADD COLUMN "touches" "bytea";--> statement-breakpoint
ALTER TABLE "fan_replays" ADD COLUMN "offsets" "bytea";--> statement-breakpoint
ALTER TABLE "replays" ADD COLUMN "touches" "bytea";--> statement-breakpoint
ALTER TABLE "replays" ADD COLUMN "offsets" "bytea";--> statement-breakpoint
ALTER TABLE "discord_guilds" ADD CONSTRAINT "discord_guilds_discord_discord_users_id_fk" FOREIGN KEY ("discord") REFERENCES "public"."discord_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discord_users" ADD CONSTRAINT "discord_users_player_players_key_fk" FOREIGN KEY ("player") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;