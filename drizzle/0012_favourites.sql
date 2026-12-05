CREATE TABLE "favourites" (
	"player" "bytea" NOT NULL,
	"song" text NOT NULL,
	"added" bigint NOT NULL,
	CONSTRAINT "favourites_player_song_pk" PRIMARY KEY("player","song")
);
--> statement-breakpoint
ALTER TABLE "favourites" ADD CONSTRAINT "favourites_player_players_key_fk" FOREIGN KEY ("player") REFERENCES "public"."players"("key") ON DELETE no action ON UPDATE no action;