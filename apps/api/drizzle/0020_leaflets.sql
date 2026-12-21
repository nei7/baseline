CREATE TABLE "leaflet_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"on" boolean DEFAULT false NOT NULL,
	"every_days" integer NOT NULL,
	"chains" text[] NOT NULL,
	"next_at" timestamp with time zone,
	"last_at" timestamp with time zone,
	"lease_until" timestamp with time zone,
	"problem" text,
	"unreachable" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leaflets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"chain" text NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"valid_from" date,
	"valid_to" date,
	"pages" integer NOT NULL,
	"pages_done" text[] DEFAULT '{}' NOT NULL,
	"pages_failed" integer DEFAULT 0 NOT NULL,
	"offers" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "leaflet_url" text;--> statement-breakpoint
ALTER TABLE "leaflet_settings" ADD CONSTRAINT "leaflet_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaflets" ADD CONSTRAINT "leaflets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leaflets_user_id_index" ON "leaflets" USING btree ("user_id");--> statement-breakpoint
CREATE TRIGGER leaflet_settings_set_updated_at BEFORE UPDATE ON leaflet_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER leaflets_set_updated_at BEFORE UPDATE ON leaflets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
