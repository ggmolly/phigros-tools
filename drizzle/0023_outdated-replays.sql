ALTER TABLE "fan_replays" ADD COLUMN "outdated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "replays" ADD COLUMN "outdated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "replays" SET "outdated" = true WHERE "status" = 'verified' AND ("result"->'recorded')::jsonb <> ("result"->'replayed')::jsonb;--> statement-breakpoint
UPDATE "fan_replays" SET "outdated" = true WHERE "status" = 'verified' AND "result"::jsonb ? 'recorded' AND ("result"->'recorded')::jsonb <> ("result"->'replayed')::jsonb;
