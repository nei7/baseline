ALTER TABLE "offers" ADD COLUMN "product_barcode" text;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "product_food_id" uuid;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "product_by" text;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "product_tried_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_product_food_id_foods_id_fk" FOREIGN KEY ("product_food_id") REFERENCES "public"."foods"("id") ON DELETE set null ON UPDATE no action;