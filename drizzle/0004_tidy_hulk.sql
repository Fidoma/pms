CREATE TABLE "ai_reception_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"reservation_id" uuid,
	"result" jsonb,
	"error_code" text,
	"expires_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_reception_actions_status" CHECK ("ai_reception_actions"."status" in ('pending', 'executing', 'completed', 'canceled', 'expired', 'invalidated', 'failed')),
	CONSTRAINT "ai_reception_actions_payload_hash_length" CHECK (char_length("ai_reception_actions"."payload_hash") = 64)
);
--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD COLUMN "booking_number" text;--> statement-breakpoint
UPDATE "pms_reservations"
SET "booking_number" = 'PMS-' || upper(substr(replace("id"::text, '-', ''), 1, 12));--> statement-breakpoint
ALTER TABLE "pms_reservations" ALTER COLUMN "booking_number" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD COLUMN "created_by_ai_action_id" uuid;--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD COLUMN "last_ai_action_id" uuid;--> statement-breakpoint
ALTER TABLE "ai_reception_actions" ADD CONSTRAINT "ai_reception_actions_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_reception_actions" ADD CONSTRAINT "ai_reception_actions_reservation_id_pms_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."pms_reservations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_reception_actions_owner_status" ON "ai_reception_actions" USING btree ("owner_user_id","status");--> statement-breakpoint
CREATE INDEX "ai_reception_actions_expires_at" ON "ai_reception_actions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pms_reservations_booking_number_unique" ON "pms_reservations" USING btree ("booking_number");--> statement-breakpoint
CREATE UNIQUE INDEX "pms_reservations_created_by_ai_action_unique" ON "pms_reservations" USING btree ("created_by_ai_action_id");--> statement-breakpoint
CREATE FUNCTION prevent_ai_reception_action_payload_change() RETURNS trigger AS $$
BEGIN
	IF NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id
		OR NEW.kind IS DISTINCT FROM OLD.kind
		OR NEW.payload IS DISTINCT FROM OLD.payload
		OR NEW.payload_hash IS DISTINCT FROM OLD.payload_hash
		OR NEW.reservation_id IS DISTINCT FROM OLD.reservation_id THEN
		RAISE EXCEPTION 'KI-Aktionsvorschläge sind unveränderlich';
	END IF;
	RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER ai_reception_actions_immutable_payload
BEFORE UPDATE ON "ai_reception_actions"
FOR EACH ROW EXECUTE FUNCTION prevent_ai_reception_action_payload_change();
