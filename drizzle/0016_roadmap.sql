CREATE TABLE "idea_replies" (
	"id" text PRIMARY KEY NOT NULL,
	"idea" text NOT NULL,
	"discord" text NOT NULL,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"at" bigint NOT NULL,
	"edited" bigint
);
--> statement-breakpoint
CREATE TABLE "idea_votes" (
	"idea" text NOT NULL,
	"player" "bytea" NOT NULL,
	"at" bigint NOT NULL,
	CONSTRAINT "idea_votes_idea_player_pk" PRIMARY KEY("idea","player")
);
--> statement-breakpoint
CREATE TABLE "ideas" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"discord" text,
	"player" "bytea",
	"name" text NOT NULL,
	"url" text NOT NULL,
	"path" jsonb NOT NULL,
	"created" bigint NOT NULL,
	"reply" text
);
--> statement-breakpoint
ALTER TABLE "idea_replies" ADD CONSTRAINT "idea_replies_idea_ideas_id_fk" FOREIGN KEY ("idea") REFERENCES "public"."ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_votes" ADD CONSTRAINT "idea_votes_idea_ideas_id_fk" FOREIGN KEY ("idea") REFERENCES "public"."ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_votes" ADD CONSTRAINT "idea_votes_player_players_key_fk" FOREIGN KEY ("player") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_player_players_key_fk" FOREIGN KEY ("player") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idea_replies_idea_at_index" ON "idea_replies" USING btree ("idea","at");