import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (table) => [index("session_user_id_idx").on(table.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("account_user_id_idx").on(table.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const pmsSettings = pgTable("pms_settings", {
  id: smallint("id").primaryKey().default(1),
  defaultArticleId: uuid("default_article_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [check("pms_settings_single_row", sql`${table.id} = 1`)]);

export const pmsRooms = pgTable("pms_rooms", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: text("number").notNull(),
  name: text("name").notNull().default(""),
  capacity: smallint("capacity").notNull().default(1),
  cleaningStatus: text("cleaning_status", { enum: ["clean", "dirty"] }).notNull().default("clean"),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("pms_rooms_number_unique").on(sql`lower(${table.number})`),
  check("pms_rooms_number_length", sql`char_length(${table.number}) between 1 and 50`),
  check("pms_rooms_name_length", sql`char_length(${table.name}) <= 100`),
  check("pms_rooms_capacity", sql`${table.capacity} between 1 and 100`),
]);

export const pmsRoomRates = pgTable("pms_room_rates", {
  id: uuid("id").primaryKey().defaultRandom(),
  roomId: uuid("room_id").notNull().references(() => pmsRooms.id, { onDelete: "cascade" }),
  occupancy: smallint("occupancy").notNull(),
  unitPrice: integer("unit_price").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("pms_room_rates_room_occupancy_unique").on(table.roomId, table.occupancy),
  index("pms_room_rates_room").on(table.roomId),
  check("pms_room_rates_occupancy", sql`${table.occupancy} between 1 and 100`),
  check("pms_room_rates_unit_price", sql`${table.unitPrice} between 0 and 999999999`),
]);

export const pmsReservations = pgTable("pms_reservations", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingNumber: text("booking_number").notNull(),
  roomId: uuid("room_id").notNull().references(() => pmsRooms.id),
  contactId: uuid("contact_id").notNull(),
  invoiceId: uuid("invoice_id").unique(),
  arrivalDate: date("arrival_date", { mode: "string" }).notNull(),
  departureDate: date("departure_date", { mode: "string" }).notNull(),
  status: text("status", { enum: ["confirmed", "canceled"] }).notNull().default("confirmed"),
  note: text("note").notNull().default(""),
  invoiceSyncPending: boolean("invoice_sync_pending").notNull().default(false),
  invoiceSyncError: text("invoice_sync_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  canceledAt: timestamp("canceled_at", { withTimezone: true }),
  createdByAiActionId: uuid("created_by_ai_action_id"),
  lastAiActionId: uuid("last_ai_action_id"),
}, (table) => [
  uniqueIndex("pms_reservations_booking_number_unique").on(table.bookingNumber),
  uniqueIndex("pms_reservations_created_by_ai_action_unique").on(table.createdByAiActionId),
  index("pms_reservations_room_period").on(table.roomId, table.arrivalDate, table.departureDate),
  index("pms_reservations_contact").on(table.contactId),
  check("pms_reservations_period", sql`${table.departureDate} > ${table.arrivalDate}`),
  check("pms_reservations_status", sql`${table.status} in ('confirmed', 'canceled')`),
]);

export const aiReceptionActions = pgTable("ai_reception_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: text("owner_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["reservation_create", "reservation_update", "reservation_cancel"] }).notNull(),
  status: text("status", { enum: ["pending", "executing", "completed", "canceled", "expired", "invalidated", "failed"] })
    .notNull()
    .default("pending"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  payloadHash: text("payload_hash").notNull(),
  reservationId: uuid("reservation_id").references(() => pmsReservations.id),
  result: jsonb("result").$type<Record<string, unknown>>(),
  errorCode: text("error_code"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("ai_reception_actions_owner_status").on(table.ownerUserId, table.status),
  index("ai_reception_actions_expires_at").on(table.expiresAt),
  check("ai_reception_actions_status", sql`${table.status} in ('pending', 'executing', 'completed', 'canceled', 'expired', 'invalidated', 'failed')`),
  check("ai_reception_actions_payload_hash_length", sql`char_length(${table.payloadHash}) = 64`),
]);

export const pmsReservationItems = pgTable("pms_reservation_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  reservationId: uuid("reservation_id").notNull().references(() => pmsReservations.id),
  position: smallint("position").notNull(),
  roomId: uuid("room_id").notNull().references(() => pmsRooms.id),
  occupancy: smallint("occupancy").notNull().default(1),
  articleId: uuid("article_id"),
  unitPrice: integer("unit_price").notNull().default(0),
  quantity: integer("quantity").notNull().default(1000),
  arrivalDate: date("arrival_date", { mode: "string" }).notNull(),
  departureDate: date("departure_date", { mode: "string" }).notNull(),
  description: text("description").notNull().default(""),
  canceledAt: timestamp("canceled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("pms_reservation_items_position_unique").on(table.reservationId, table.position),
  index("pms_reservation_items_room_period").on(table.roomId, table.arrivalDate, table.departureDate),
  check("pms_reservation_items_period", sql`${table.departureDate} > ${table.arrivalDate}`),
  check("pms_reservation_items_occupancy", sql`${table.occupancy} between 1 and 100`),
  check("pms_reservation_items_unit_price", sql`${table.unitPrice} between 0 and 999999999`),
  check("pms_reservation_items_quantity", sql`${table.quantity} between 1 and 2147483647`),
]);

export const pmsTourismReports = pgTable("pms_tourism_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  year: smallint("year").notNull(),
  month: smallint("month").notNull(),
  bedsOffered: integer("beds_offered").notNull().default(0),
  availableGuestRoomDays: integer("available_guest_room_days").notNull().default(0),
  occupiedGuestRoomDays: integer("occupied_guest_room_days").notNull().default(0),
  remarks: text("remarks").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("pms_tourism_reports_period_unique").on(table.year, table.month)]);

export const pmsTourismCountryValues = pgTable("pms_tourism_country_values", {
  reportId: uuid("report_id").notNull().references(() => pmsTourismReports.id, { onDelete: "cascade" }),
  countryKey: text("country_key").notNull(),
  arrivals: integer("arrivals").notNull().default(0),
  overnightStays: integer("overnight_stays").notNull().default(0),
}, (table) => [primaryKey({ columns: [table.reportId, table.countryKey] })]);
