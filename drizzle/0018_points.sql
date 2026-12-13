ALTER TABLE "fan_charts" ADD COLUMN "worth" double precision;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "points" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "players_points_index" ON "players" USING btree ("points" DESC NULLS LAST);