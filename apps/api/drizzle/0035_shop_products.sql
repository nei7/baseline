CREATE TABLE "shop_looks" (
	"name" text PRIMARY KEY NOT NULL,
	"as_of" date,
	"busy_until" timestamp with time zone,
	"stamp" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_pages_without" (
	"chain" text NOT NULL,
	"number" text NOT NULL,
	"read_on" date NOT NULL,
	CONSTRAINT "shop_pages_without_chain_number_pk" PRIMARY KEY("chain","number")
);
--> statement-breakpoint
CREATE TABLE "shop_products" (
	"id" text PRIMARY KEY NOT NULL,
	"chain" text NOT NULL,
	"number" text NOT NULL,
	"listed_by" text DEFAULT 'site' NOT NULL,
	"shop" text,
	"photographed_on" date,
	"name" text NOT NULL,
	"brand" text,
	"url" text NOT NULL,
	"photo" text,
	"picture" text,
	"category" text,
	"aisle" text NOT NULL,
	"amount" double precision,
	"unit" text,
	"loose" boolean DEFAULT false NOT NULL,
	"barcode" text,
	"price_gr" integer,
	"price_from" date,
	"price_to" date,
	"prices" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"label" jsonb,
	"ingredients" text,
	"for_children" boolean DEFAULT false NOT NULL,
	"kind_of" text,
	"glovo" jsonb,
	"read_on" date NOT NULL,
	"page_read_on" date,
	"gone_on" date,
	"known" jsonb,
	"known_by" text,
	"food_id" uuid,
	"twin_of" text,
	"thing" text,
	"chains" integer DEFAULT 1 NOT NULL,
	"score" integer,
	"claims" text[] DEFAULT '{}' NOT NULL,
	"has_list" boolean DEFAULT false NOT NULL,
	"protein_per_zloty" double precision,
	"search_text" text NOT NULL,
	"sort_name" text NOT NULL,
	"name_key" text,
	"words_key" text NOT NULL,
	"head" text,
	"stems" text[] DEFAULT '{}' NOT NULL,
	"first" text,
	"list_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "shop_products_chain_name_key_index" ON "shop_products" USING btree ("chain","name_key");--> statement-breakpoint
CREATE INDEX "shop_products_name_key_index" ON "shop_products" USING btree ("name_key");--> statement-breakpoint
CREATE INDEX "shop_products_chain_head_index" ON "shop_products" USING btree ("chain","head");--> statement-breakpoint
CREATE INDEX "shop_products_chain_list_name_index" ON "shop_products" USING btree ("chain","list_name");--> statement-breakpoint
CREATE INDEX "shop_products_barcode_index" ON "shop_products" USING btree ("barcode");--> statement-breakpoint
CREATE INDEX "shop_products_food_id_index" ON "shop_products" USING btree ("food_id");--> statement-breakpoint
CREATE INDEX "shop_products_thing_index" ON "shop_products" USING btree ("thing");--> statement-breakpoint
CREATE INDEX "shop_products_url_index" ON "shop_products" USING btree ("url");--> statement-breakpoint
CREATE INDEX "shop_products_twin_of_index" ON "shop_products" USING btree ("twin_of");--> statement-breakpoint
CREATE INDEX "shop_products_shelf_index" ON "shop_products" USING btree ("thing","chain","listed_by","price_gr","price_from","price_to","id","sort_name","aisle","score","claims","has_list","protein_per_zloty","chains") WHERE gone_on is null and twin_of is null;--> statement-breakpoint
CREATE INDEX "shop_products_stems_index" ON "shop_products" USING gin ("stems");--> statement-breakpoint
CREATE INDEX "shop_products_search_text_index" ON "shop_products" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "foods_search_text_index" ON "foods" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE TRIGGER shop_products_set_updated_at BEFORE UPDATE ON "shop_products" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
CREATE TRIGGER shop_looks_set_updated_at BEFORE UPDATE ON "shop_looks" FOR EACH ROW EXECUTE FUNCTION set_updated_at();--> statement-breakpoint
-- One food may be sold by several chains now: which product of which chain it is, says shop_products.food_id.
UPDATE "foods" SET "source" = 'shop', "source_id" = NULL WHERE "source" IN ('biedronka', 'lidl', 'dino');
