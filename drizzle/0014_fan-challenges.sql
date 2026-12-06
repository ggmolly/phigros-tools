ALTER TABLE "challenges" ALTER COLUMN "replay" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "challenges" ADD COLUMN "fan" text;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_fan_fan_replays_sha256_fk" FOREIGN KEY ("fan") REFERENCES "public"."fan_replays"("sha256") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenges_fan_index" ON "challenges" USING btree ("fan");