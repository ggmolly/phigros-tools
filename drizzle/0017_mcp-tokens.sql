CREATE TABLE "mcp_tokens" (
	"hash" "bytea" PRIMARY KEY NOT NULL,
	"owner" "bytea" NOT NULL,
	"name" text NOT NULL,
	"created" bigint NOT NULL,
	"used" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_owner_players_key_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;