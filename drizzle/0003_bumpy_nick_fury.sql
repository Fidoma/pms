CREATE TABLE "pms_room_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"occupancy" smallint NOT NULL,
	"unit_price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pms_room_rates_occupancy" CHECK ("pms_room_rates"."occupancy" between 1 and 100),
	CONSTRAINT "pms_room_rates_unit_price" CHECK ("pms_room_rates"."unit_price" between 0 and 999999999)
);
--> statement-breakpoint
ALTER TABLE "pms_reservation_items" ADD COLUMN "occupancy" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "pms_room_rates" ADD CONSTRAINT "pms_room_rates_room_id_pms_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."pms_rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pms_room_rates_room_occupancy_unique" ON "pms_room_rates" USING btree ("room_id","occupancy");--> statement-breakpoint
CREATE INDEX "pms_room_rates_room" ON "pms_room_rates" USING btree ("room_id");--> statement-breakpoint
ALTER TABLE "pms_reservation_items" ADD CONSTRAINT "pms_reservation_items_occupancy" CHECK ("pms_reservation_items"."occupancy" between 1 and 100);