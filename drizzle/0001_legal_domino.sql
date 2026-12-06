ALTER TABLE "pms_reservation_items" ADD COLUMN "quantity" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
UPDATE "pms_reservation_items"
SET "quantity" = ("departure_date" - "arrival_date") * 1000;--> statement-breakpoint
ALTER TABLE "pms_reservation_items" ADD CONSTRAINT "pms_reservation_items_quantity" CHECK ("pms_reservation_items"."quantity" between 1 and 2147483647);
