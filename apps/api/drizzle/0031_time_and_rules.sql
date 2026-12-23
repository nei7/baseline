CREATE TABLE "habit_counts" (
	"habit_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text,
	"value" double precision,
	"final" boolean NOT NULL,
	"parts" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "habit_counts_habit_id_local_date_pk" PRIMARY KEY("habit_id","local_date")
);
--> statement-breakpoint
CREATE TABLE "coding_days" (
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"until" integer NOT NULL,
	"total_s" integer NOT NULL,
	"spans" jsonb,
	"projects" jsonb NOT NULL,
	"languages" jsonb NOT NULL,
	"editors" jsonb NOT NULL,
	"categories" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coding_days_user_id_local_date_pk" PRIMARY KEY("user_id","local_date")
);
--> statement-breakpoint
CREATE TABLE "coding_links" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"hours" boolean DEFAULT true NOT NULL,
	"problem" text,
	"next_at" timestamp with time zone NOT NULL,
	"last_at" timestamp with time zone,
	"asked_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"back_to" date,
	"back_done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "screen_days" (
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"tracker_id" text NOT NULL,
	"until" integer NOT NULL,
	"total_s" integer NOT NULL,
	"unlocks" jsonb NOT NULL,
	"sessions" jsonb NOT NULL,
	"apps" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screen_days_user_id_local_date_tracker_id_pk" PRIMARY KEY("user_id","local_date","tracker_id")
);
--> statement-breakpoint
ALTER TABLE "habit_schedules" ADD COLUMN "rule" jsonb;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "counted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "habit_counts" ADD CONSTRAINT "habit_counts_habit_id_habits_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "habit_counts" ADD CONSTRAINT "habit_counts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coding_days" ADD CONSTRAINT "coding_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coding_links" ADD CONSTRAINT "coding_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen_days" ADD CONSTRAINT "screen_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screen_days" ADD CONSTRAINT "screen_days_user_id_tracker_id_trackers_user_id_id_fk" FOREIGN KEY ("user_id","tracker_id") REFERENCES "public"."trackers"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "habit_counts_user_id_local_date_index" ON "habit_counts" USING btree ("user_id","local_date");--> statement-breakpoint
CREATE TRIGGER habit_counts_set_updated_at BEFORE UPDATE ON habit_counts FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER coding_days_set_updated_at BEFORE UPDATE ON coding_days FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER coding_links_set_updated_at BEFORE UPDATE ON coding_links FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER screen_days_set_updated_at BEFORE UPDATE ON screen_days FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- A habit that kept itself did so on every day since its first, whenever that was switched on:
-- nothing said from when. So its rule goes into every version of its schedule, and its history
-- stays what it was. The counts themselves are written by the server (src/habits/backfill.ts).
UPDATE habit_schedules AS version
SET rule = CASE habit.auto->>'type'
	WHEN 'workout' THEN '{"weekly": false, "all": [{"of": "workouts", "least": 1}]}'::jsonb
	WHEN 'sleep' THEN jsonb_build_object('weekly', false, 'all', jsonb_build_array(jsonb_build_object('of', 'sleep_hours', 'least', habit.auto->'hours')))
	ELSE jsonb_build_object('weekly', false, 'all', jsonb_build_array(
		CASE WHEN jsonb_typeof(habit.auto->'kind') = 'string'
			THEN jsonb_build_object('of', 'journal', 'only', jsonb_build_array(habit.auto->'kind'), 'least', 1)
			ELSE jsonb_build_object('of', 'journal', 'least', 1)
		END))
	END
FROM habits AS habit
WHERE version.habit_id = habit.id AND habit.kind = 'boolean' AND habit.auto->>'type' IN ('workout', 'sleep', 'journal');
