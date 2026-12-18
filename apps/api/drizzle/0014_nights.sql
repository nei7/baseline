CREATE TABLE "nights" (
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL,
	"asleep_min" smallint NOT NULL,
	"deep_min" smallint,
	"rem_min" smallint,
	"light_min" smallint,
	"resting_hr" double precision,
	"hrv_ms" double precision,
	"breaths_per_min" double precision,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nights_user_id_local_date_pk" PRIMARY KEY("user_id","local_date")
);
--> statement-breakpoint
ALTER TABLE "nights" ADD CONSTRAINT "nights_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER nights_set_updated_at BEFORE UPDATE ON nights FOR EACH ROW EXECUTE FUNCTION set_updated_at();