CREATE TABLE "aims" (
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"effective_from" date NOT NULL,
	"active" boolean NOT NULL,
	"amount" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aims_user_id_kind_effective_from_pk" PRIMARY KEY("user_id","kind","effective_from")
);
--> statement-breakpoint
ALTER TABLE "aims" ADD CONSTRAINT "aims_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER aims_set_updated_at BEFORE UPDATE ON aims FOR EACH ROW EXECUTE FUNCTION set_updated_at();
