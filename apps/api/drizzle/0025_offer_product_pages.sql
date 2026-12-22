ALTER TABLE "offers" ADD COLUMN "product_url" text;--> statement-breakpoint
ALTER TABLE "prices" ADD COLUMN "product" text;--> statement-breakpoint
-- An offer whose address is not that of a leaflet was read from the page of its product.
UPDATE "offers" SET "product_url" = "leaflet_url"
WHERE "leaflet_url" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "leaflets" WHERE "leaflets"."user_id" = "offers"."user_id" AND "leaflets"."url" = "offers"."leaflet_url");
