CREATE TABLE "assistant_connections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"allow" jsonb NOT NULL,
	"may_write" boolean DEFAULT false NOT NULL,
	"may_edit" boolean DEFAULT false NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assistant_connections_keyHash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "connection_actions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"tool" text NOT NULL,
	"label" text NOT NULL,
	"target_kind" text,
	"target_id" uuid,
	"before" jsonb,
	"after" jsonb,
	"restored_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assistant_connections" ADD CONSTRAINT "assistant_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_actions" ADD CONSTRAINT "connection_actions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_actions" ADD CONSTRAINT "connection_actions_connection_id_assistant_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."assistant_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assistant_connections_user_id_index" ON "assistant_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "connection_actions_connection_id_created_at_index" ON "connection_actions" USING btree ("connection_id","created_at");--> statement-breakpoint
CREATE INDEX "connection_actions_user_id_target_kind_target_id_index" ON "connection_actions" USING btree ("user_id","target_kind","target_id");--> statement-breakpoint
CREATE TRIGGER assistant_connections_set_updated_at BEFORE UPDATE ON assistant_connections FOR EACH ROW EXECUTE FUNCTION set_updated_at();
