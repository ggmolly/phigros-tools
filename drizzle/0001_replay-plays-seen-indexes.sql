DROP INDEX "replays_key_index";--> statement-breakpoint
CREATE INDEX "players_seen_index" ON "players" USING btree ("seen");--> statement-breakpoint
CREATE INDEX "plays_played_index" ON "plays" USING brin ("played");--> statement-breakpoint
CREATE INDEX "replays_key_song_level_score_mods_index" ON "replays" USING btree ("key","song","level","score","mods");--> statement-breakpoint
CREATE INDEX "replays_created_index" ON "replays" USING btree ("created") WHERE "replays"."status" = 'pending';