ALTER TABLE "fan_modded" ALTER COLUMN "factor" DROP NOT NULL;--> statement-breakpoint
UPDATE "fan_charts" SET "worth" = NULL WHERE "site" <> 'phigrospp';--> statement-breakpoint
UPDATE "modded" SET "factor" = NULL;--> statement-breakpoint
UPDATE "fan_modded" SET "factor" = NULL;
