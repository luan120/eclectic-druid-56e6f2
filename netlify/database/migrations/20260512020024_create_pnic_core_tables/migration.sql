CREATE TABLE IF NOT EXISTS "pnic_jurors" (
	"name" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pnic_settings" (
	"id" text PRIMARY KEY DEFAULT 'pnic2026' NOT NULL,
	"pond" jsonb DEFAULT '{"amb":33,"soc":33,"eco":34}'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pnic_votes" (
	"juror_name" text NOT NULL,
	"category_id" text NOT NULL,
	"invention_id" integer NOT NULL,
	"amb" integer DEFAULT 0 NOT NULL,
	"soc" integer DEFAULT 0 NOT NULL,
	"eco" integer DEFAULT 0 NOT NULL,
	"oa" text DEFAULT '' NOT NULL,
	"os" text DEFAULT '' NOT NULL,
	"oe" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pnic_votes_pkey" PRIMARY KEY("juror_name","category_id","invention_id")
);
--> statement-breakpoint
DO $$
BEGIN
	IF NOT EXISTS (
		SELECT 1
		FROM pg_constraint
		WHERE conname = 'pnic_votes_juror_name_pnic_jurors_name_fkey'
	) AND NOT EXISTS (
		SELECT 1
		FROM pg_constraint
		WHERE conname = 'pnic_votes_juror_name_pnic_jurors_name_fk'
	) THEN
		ALTER TABLE "pnic_votes" ADD CONSTRAINT "pnic_votes_juror_name_pnic_jurors_name_fkey" FOREIGN KEY ("juror_name") REFERENCES "pnic_jurors"("name") ON DELETE CASCADE ON UPDATE CASCADE;
	END IF;
END $$;
