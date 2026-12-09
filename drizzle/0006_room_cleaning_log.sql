CREATE TABLE "pms_room_cleanings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"cleaned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pms_room_cleanings" ADD CONSTRAINT "pms_room_cleanings_room_id_pms_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."pms_rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pms_room_cleanings_room_time" ON "pms_room_cleanings" USING btree ("room_id","cleaned_at");