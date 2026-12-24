CREATE TABLE "chartreux_rows" (
	"run" text NOT NULL,
	"part" text NOT NULL,
	"step" integer NOT NULL,
	"numbers" jsonb NOT NULL,
	CONSTRAINT "chartreux_rows_run_part_step_pk" PRIMARY KEY("run","part","step")
);
--> statement-breakpoint
CREATE TABLE "chartreux_runs" (
	"name" text PRIMARY KEY NOT NULL,
	"at" bigint NOT NULL,
	"steps" integer NOT NULL,
	"size" text
);
--> statement-breakpoint
ALTER TABLE "chartreux_rows" ADD CONSTRAINT "chartreux_rows_run_chartreux_runs_name_fk" FOREIGN KEY ("run") REFERENCES "public"."chartreux_runs"("name") ON DELETE cascade ON UPDATE no action;