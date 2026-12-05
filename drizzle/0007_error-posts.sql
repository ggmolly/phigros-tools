CREATE TABLE "error_posts" (
	"source" text NOT NULL,
	"message" text NOT NULL,
	"at" bigint NOT NULL,
	CONSTRAINT "error_posts_source_message_pk" PRIMARY KEY("source","message")
);
