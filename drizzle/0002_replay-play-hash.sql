ALTER TABLE "replays" ADD COLUMN "play" text;--> statement-breakpoint
ALTER TABLE "replays" ADD CONSTRAINT "replays_play_unique" UNIQUE("play");