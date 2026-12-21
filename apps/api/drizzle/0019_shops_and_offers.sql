CREATE TABLE "followed_shops" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"source_id" text NOT NULL,
	"name" text NOT NULL,
	"chain" text NOT NULL,
	"address" text,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"opening_hours" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"chain" text NOT NULL,
	"name" text NOT NULL,
	"product" text NOT NULL,
	"category" text,
	"amount" double precision,
	"unit" text,
	"price_gr" integer,
	"regular_price_gr" integer,
	"condition" text,
	"valid_from" date NOT NULL,
	"valid_to" date NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "followed_shops" ADD CONSTRAINT "followed_shops_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "followed_shops_user_id_source_id_unique" ON "followed_shops" USING btree ("user_id","source_id") WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX "offers_user_id_valid_to_index" ON "offers" USING btree ("user_id","valid_to");--> statement-breakpoint
CREATE TRIGGER followed_shops_set_updated_at BEFORE UPDATE ON followed_shops FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER offers_set_updated_at BEFORE UPDATE ON offers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
