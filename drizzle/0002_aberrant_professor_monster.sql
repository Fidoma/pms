ALTER TABLE "pms_reservations" ADD COLUMN "invoice_sync_pending" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD COLUMN "invoice_sync_error" text;