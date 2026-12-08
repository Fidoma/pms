ALTER TABLE "pms_reservations" ADD COLUMN "external_source" text;--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD COLUMN "external_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "pms_reservations_external_unique" ON "pms_reservations" USING btree ("external_source","external_id");
