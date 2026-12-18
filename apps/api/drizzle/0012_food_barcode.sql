ALTER TABLE "foods" ADD COLUMN "barcode" text;--> statement-breakpoint
CREATE INDEX "foods_user_id_barcode_index" ON "foods" USING btree ("user_id","barcode");