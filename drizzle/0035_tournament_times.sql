ALTER TABLE "tournament_matches" ADD COLUMN "at" bigint;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "paused" boolean DEFAULT false NOT NULL;