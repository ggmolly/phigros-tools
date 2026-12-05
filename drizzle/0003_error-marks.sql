CREATE TABLE "error_marks" (
	"source" text NOT NULL,
	"message" text NOT NULL,
	"state" text NOT NULL,
	"version" text NOT NULL,
	"at" bigint NOT NULL,
	"by" text NOT NULL,
	CONSTRAINT "error_marks_source_message_pk" PRIMARY KEY("source","message")
);
