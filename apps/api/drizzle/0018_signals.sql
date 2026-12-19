CREATE TABLE "heart_days" (
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"tracker_id" text NOT NULL,
	"beats" jsonb NOT NULL,
	"still_beats" jsonb NOT NULL,
	"hrv" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "heart_days_user_id_local_date_tracker_id_pk" PRIMARY KEY("user_id","local_date","tracker_id")
);
--> statement-breakpoint
CREATE TABLE "step_days" (
	"user_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"tracker_id" text NOT NULL,
	"steps" jsonb NOT NULL,
	"worn_min" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "step_days_user_id_local_date_tracker_id_pk" PRIMARY KEY("user_id","local_date","tracker_id")
);
--> statement-breakpoint
CREATE TABLE "workout_hearts" (
	"user_id" uuid NOT NULL,
	"workout_id" uuid NOT NULL,
	"tracker_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"beats" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workout_hearts_workout_id_tracker_id_pk" PRIMARY KEY("workout_id","tracker_id")
);
--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "steps_chosen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trackers" ADD COLUMN "heart_chosen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "heart_days" ADD CONSTRAINT "heart_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heart_days" ADD CONSTRAINT "heart_days_user_id_tracker_id_trackers_user_id_id_fk" FOREIGN KEY ("user_id","tracker_id") REFERENCES "public"."trackers"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_days" ADD CONSTRAINT "step_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_days" ADD CONSTRAINT "step_days_user_id_tracker_id_trackers_user_id_id_fk" FOREIGN KEY ("user_id","tracker_id") REFERENCES "public"."trackers"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_hearts" ADD CONSTRAINT "workout_hearts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_hearts" ADD CONSTRAINT "workout_hearts_workout_id_workouts_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workouts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_hearts" ADD CONSTRAINT "workout_hearts_user_id_tracker_id_trackers_user_id_id_fk" FOREIGN KEY ("user_id","tracker_id") REFERENCES "public"."trackers"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER heart_days_set_updated_at BEFORE UPDATE ON heart_days FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER step_days_set_updated_at BEFORE UPDATE ON step_days FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER workout_hearts_set_updated_at BEFORE UPDATE ON workout_hearts FOR EACH ROW EXECUTE FUNCTION set_updated_at();