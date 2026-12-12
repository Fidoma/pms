ALTER TABLE "pms_settings" ADD COLUMN "booking_number_format" text DEFAULT 'PMS-yyyy-0001' NOT NULL;--> statement-breakpoint
ALTER TABLE "pms_settings" ADD COLUMN "booking_number_counter" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pms_settings" ADD COLUMN "booking_number_year" smallint;