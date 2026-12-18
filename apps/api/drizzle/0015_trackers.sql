CREATE TABLE "trackers" (
	"user_id" uuid NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"key_hash" text,
	"synced_at" timestamp with time zone,
	"chosen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trackers_user_id_id_pk" PRIMARY KEY("user_id","id"),
	CONSTRAINT "trackers_keyHash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER trackers_set_updated_at BEFORE UPDATE ON trackers FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- The app a night came from becomes a tracker. It goes by its package until the phone says its name.
INSERT INTO "trackers" ("user_id", "id", "name", "synced_at", "created_at")
	SELECT "user_id", "source", left("source", 120), max("updated_at"), min("created_at") FROM "nights" GROUP BY "user_id", "source";--> statement-breakpoint
ALTER TABLE "nights" RENAME COLUMN "source" TO "tracker_id";--> statement-breakpoint
ALTER TABLE "nights" DROP CONSTRAINT "nights_user_id_local_date_pk";--> statement-breakpoint
ALTER TABLE "nights" ADD CONSTRAINT "nights_user_id_local_date_tracker_id_pk" PRIMARY KEY("user_id","local_date","tracker_id");--> statement-breakpoint
ALTER TABLE "nights" ADD CONSTRAINT "nights_user_id_tracker_id_trackers_user_id_id_fk" FOREIGN KEY ("user_id","tracker_id") REFERENCES "public"."trackers"("user_id","id") ON DELETE cascade ON UPDATE no action;
