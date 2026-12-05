DROP INDEX "players_rks_verified_rks_verified_at_index";--> statement-breakpoint
ALTER TABLE "players" DROP COLUMN "rks_verified";--> statement-breakpoint
ALTER TABLE "players" DROP COLUMN "rks_verified_at";