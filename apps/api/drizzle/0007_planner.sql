CREATE TABLE "planner_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"local_date" date,
	"start_time" text,
	"duration_min" integer,
	"priority" text NOT NULL,
	"energy" text,
	"repeat" jsonb,
	"repeat_from" date,
	"round_date" date,
	"series_id" uuid,
	"done_at" timestamp with time zone,
	"done_date" date,
	"activity" jsonb,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "planner_items" ADD CONSTRAINT "planner_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_items_user_id_local_date_index" ON "planner_items" USING btree ("user_id","local_date");--> statement-breakpoint
CREATE INDEX "planner_items_user_id_done_date_index" ON "planner_items" USING btree ("user_id","done_date");--> statement-breakpoint
CREATE INDEX "planner_items_open_tasks" ON "planner_items" USING btree ("user_id") WHERE "planner_items"."kind" = 'task' and "planner_items"."done_at" is null and "planner_items"."deleted_at" is null;--> statement-breakpoint
CREATE TRIGGER planner_items_set_updated_at BEFORE UPDATE ON planner_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();
