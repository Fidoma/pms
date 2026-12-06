CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pms_reservation_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reservation_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"room_id" uuid NOT NULL,
	"article_id" uuid,
	"unit_price" integer DEFAULT 0 NOT NULL,
	"arrival_date" date NOT NULL,
	"departure_date" date NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"canceled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pms_reservation_items_period" CHECK ("pms_reservation_items"."departure_date" > "pms_reservation_items"."arrival_date"),
	CONSTRAINT "pms_reservation_items_unit_price" CHECK ("pms_reservation_items"."unit_price" between 0 and 999999999)
);
--> statement-breakpoint
CREATE TABLE "pms_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"invoice_id" uuid,
	"arrival_date" date NOT NULL,
	"departure_date" date NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"canceled_at" timestamp with time zone,
	CONSTRAINT "pms_reservations_invoice_id_unique" UNIQUE("invoice_id"),
	CONSTRAINT "pms_reservations_period" CHECK ("pms_reservations"."departure_date" > "pms_reservations"."arrival_date"),
	CONSTRAINT "pms_reservations_status" CHECK ("pms_reservations"."status" in ('confirmed', 'canceled'))
);
--> statement-breakpoint
CREATE TABLE "pms_rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"capacity" smallint DEFAULT 1 NOT NULL,
	"cleaning_status" text DEFAULT 'clean' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pms_rooms_number_length" CHECK (char_length("pms_rooms"."number") between 1 and 50),
	CONSTRAINT "pms_rooms_name_length" CHECK (char_length("pms_rooms"."name") <= 100),
	CONSTRAINT "pms_rooms_capacity" CHECK ("pms_rooms"."capacity" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "pms_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"default_article_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pms_settings_single_row" CHECK ("pms_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "pms_tourism_country_values" (
	"report_id" uuid NOT NULL,
	"country_key" text NOT NULL,
	"arrivals" integer DEFAULT 0 NOT NULL,
	"overnight_stays" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pms_tourism_country_values_report_id_country_key_pk" PRIMARY KEY("report_id","country_key")
);
--> statement-breakpoint
CREATE TABLE "pms_tourism_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"year" smallint NOT NULL,
	"month" smallint NOT NULL,
	"beds_offered" integer DEFAULT 0 NOT NULL,
	"available_guest_room_days" integer DEFAULT 0 NOT NULL,
	"occupied_guest_room_days" integer DEFAULT 0 NOT NULL,
	"remarks" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pms_reservation_items" ADD CONSTRAINT "pms_reservation_items_reservation_id_pms_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."pms_reservations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pms_reservation_items" ADD CONSTRAINT "pms_reservation_items_room_id_pms_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."pms_rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD CONSTRAINT "pms_reservations_room_id_pms_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."pms_rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pms_tourism_country_values" ADD CONSTRAINT "pms_tourism_country_values_report_id_pms_tourism_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."pms_tourism_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pms_reservation_items_position_unique" ON "pms_reservation_items" USING btree ("reservation_id","position");--> statement-breakpoint
CREATE INDEX "pms_reservation_items_room_period" ON "pms_reservation_items" USING btree ("room_id","arrival_date","departure_date");--> statement-breakpoint
CREATE INDEX "pms_reservations_room_period" ON "pms_reservations" USING btree ("room_id","arrival_date","departure_date");--> statement-breakpoint
CREATE INDEX "pms_reservations_contact" ON "pms_reservations" USING btree ("contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pms_rooms_number_unique" ON "pms_rooms" USING btree (lower("number"));--> statement-breakpoint
CREATE UNIQUE INDEX "pms_tourism_reports_period_unique" ON "pms_tourism_reports" USING btree ("year","month");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "pms_reservations" ADD CONSTRAINT "pms_reservations_no_overlap"
  EXCLUDE USING gist (
    room_id WITH =,
    daterange(arrival_date, departure_date, '[)') WITH &&
  ) WHERE (status = 'confirmed');
--> statement-breakpoint
ALTER TABLE "pms_reservation_items" ADD CONSTRAINT "pms_reservation_items_no_overlap"
  EXCLUDE USING gist (
    room_id WITH =,
    daterange(arrival_date, departure_date, '[)') WITH &&,
    reservation_id WITH <>
  ) WHERE (canceled_at IS NULL);
