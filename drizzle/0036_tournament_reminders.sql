ALTER TABLE "tournaments" ADD COLUMN "removed" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "changed" bigint;--> statement-breakpoint
CREATE INDEX "tournament_matches_room_index" ON "tournament_matches" USING btree ("room");--> statement-breakpoint
CREATE INDEX "tournament_matches_a_index" ON "tournament_matches" USING btree ("a");--> statement-breakpoint
CREATE INDEX "tournament_matches_b_index" ON "tournament_matches" USING btree ("b");--> statement-breakpoint
CREATE INDEX "tournament_matches_state_index" ON "tournament_matches" USING btree ("state");