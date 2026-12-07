import { createHash } from "node:crypto";
import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { createHabenContact } from "../haben-api.ts";
import { env } from "../env.ts";
import { UserError } from "../errors.ts";
import { db, schema } from "../pms/database.ts";
import { activeHostArticles } from "../pms/host-data.ts";
import { createReservation, listReservations, cancelReservation, updateReservation } from "../pms/reservations.ts";
import { getPmsSettings } from "../pms/settings.ts";
import {
  AiActionConfirmationError,
  AiActionInvalidatedError,
  confirmPreparedAction,
  type AiActionExecutionResult,
  type AiActionRecord,
  type AiActionStore,
} from "./action-coordinator.ts";

const ACTION_TTL_MS = 15 * 60_000;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const guestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
});

export const prepareReservationInputSchema = z.object({
  arrivalDate: isoDate,
  departureDate: isoDate,
  guests: z.number().int().min(1).max(100),
  roomNumber: z.string().trim().min(1).max(50),
  guestName: z.string().trim().min(1).max(200),
  guestEmail: z.string().trim().email().max(320),
}).refine((value) => value.departureDate > value.arrivalDate, { path: ["departureDate"], message: "Die Abreise muss nach der Anreise liegen." });

export const prepareChangeInputSchema = z.object({
  bookingNumber: z.string().trim().min(1).max(50),
  arrivalDate: isoDate.nullable(),
  departureDate: isoDate.nullable(),
  guests: z.number().int().min(1).max(100).nullable(),
  roomNumber: z.string().trim().min(1).max(50).nullable(),
});

export const bookingNumberInputSchema = z.object({ bookingNumber: z.string().trim().min(1).max(50) });
export const confirmActionInputSchema = z.object({ actionId: z.uuid(), payloadHash: z.string().regex(/^[a-f0-9]{64}$/) });

const stayPayloadSchema = z.object({
  roomId: z.uuid(),
  roomNumber: z.string(),
  roomName: z.string(),
  arrivalDate: isoDate,
  departureDate: isoDate,
  guests: z.number().int(),
  nights: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
  totalCents: z.number().int().nonnegative(),
  articleId: z.uuid(),
  articleDescription: z.string(),
  description: z.string(),
});

const createPayloadSchema = z.object({ kind: z.literal("reservation_create"), guest: guestSchema, stay: stayPayloadSchema });
const updatePayloadSchema = z.object({
  kind: z.literal("reservation_update"),
  reservationId: z.uuid(),
  bookingNumber: z.string(),
  contactId: z.uuid(),
  guestName: z.string(),
  stay: stayPayloadSchema,
  changes: z.array(z.string()),
});
const cancelPayloadSchema = z.object({
  kind: z.literal("reservation_cancel"),
  reservationId: z.uuid(),
  bookingNumber: z.string(),
  guestName: z.string(),
  stay: stayPayloadSchema.omit({ articleId: true, articleDescription: true, unitPriceCents: true, totalCents: true }).extend({
    totalCents: z.number().int().nonnegative(),
  }),
  consequence: z.string(),
});

type StayPayload = z.infer<typeof stayPayloadSchema>;
export type PreparedActionView = {
  actionId: string;
  payloadHash: string;
  kind: "reservation_create" | "reservation_update" | "reservation_cancel";
  expiresAt: string;
  guestName: string;
  bookingNumber?: string;
  arrivalDate: string;
  departureDate: string;
  roomNumber: string;
  roomName: string;
  guests: number;
  totalCents: number;
  total: string;
  changes: string[];
  consequence?: string;
  requiresExplicitApproval: true;
};

const euro = (cents: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function actionPayloadHash(payload: Record<string, unknown>): string {
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}

function assertTestMode(): void {
  if (env().AI_RECEPTION_WRITE_MODE !== "test") {
    throw new UserError("Schreibende KI-Funktionen sind deaktiviert. Für isolierte Tests AI_RECEPTION_WRITE_MODE=test setzen.");
  }
}

function assertSyntheticGuest(email: string): void {
  if (!email.toLocaleLowerCase("de").endsWith("@example.test")) {
    throw new UserError("Im KI-Testmodus sind ausschließlich synthetische Gäste mit einer @example.test-Adresse erlaubt.");
  }
}

function nightsBetween(arrivalDate: string, departureDate: string): number {
  const nights = (Date.parse(`${departureDate}T00:00:00Z`) - Date.parse(`${arrivalDate}T00:00:00Z`)) / 86_400_000;
  if (!Number.isInteger(nights) || nights < 1 || nights > 366) throw new UserError("Der Aufenthalt muss zwischen einer und 366 Nächten liegen.");
  return nights;
}

async function roomOffer(roomNumber: string, guests: number, arrivalDate: string, departureDate: string, preferredArticleId?: string): Promise<StayPayload> {
  const nights = nightsBetween(arrivalDate, departureDate);
  const [offer] = await db
    .select({
      roomId: schema.pmsRooms.id,
      roomNumber: schema.pmsRooms.number,
      roomName: schema.pmsRooms.name,
      unitPriceCents: schema.pmsRoomRates.unitPrice,
    })
    .from(schema.pmsRooms)
    .innerJoin(schema.pmsRoomRates, and(eq(schema.pmsRoomRates.roomId, schema.pmsRooms.id), eq(schema.pmsRoomRates.occupancy, guests)))
    .where(and(isNull(schema.pmsRooms.archivedAt), sql`lower(${schema.pmsRooms.number}) = lower(${roomNumber})`));
  if (!offer) throw new UserError("Das Zimmer wurde nicht gefunden oder besitzt für diese Gästezahl keinen Preis.");

  const [settings, articles] = await Promise.all([getPmsSettings(), activeHostArticles()]);
  const article = articles.find((candidate) => candidate.id === (preferredArticleId ?? settings.defaultArticleId));
  if (!article) throw new UserError("Für KI-Reservierungen ist kein aktiver Standardartikel konfiguriert.");
  return {
    ...offer,
    roomName: offer.roomName || `Zimmer ${offer.roomNumber}`,
    arrivalDate,
    departureDate,
    guests,
    nights,
    totalCents: offer.unitPriceCents * nights,
    articleId: article.id,
    articleDescription: article.description,
    description: "",
  };
}

async function assertRoomAvailable(stay: StayPayload, excludeReservationId?: string): Promise<void> {
  const conflicts = await db
    .select({ id: schema.pmsReservationItems.id })
    .from(schema.pmsReservationItems)
    .innerJoin(schema.pmsReservations, eq(schema.pmsReservationItems.reservationId, schema.pmsReservations.id))
    .where(and(
      eq(schema.pmsReservationItems.roomId, stay.roomId),
      eq(schema.pmsReservations.status, "confirmed"),
      isNull(schema.pmsReservationItems.canceledAt),
      lt(schema.pmsReservationItems.arrivalDate, stay.departureDate),
      gt(schema.pmsReservationItems.departureDate, stay.arrivalDate),
      excludeReservationId ? ne(schema.pmsReservationItems.reservationId, excludeReservationId) : undefined,
    ))
    .limit(1);
  if (conflicts.length > 0) throw new AiActionInvalidatedError("Das Zimmer ist inzwischen nicht mehr verfügbar.", "availability_changed");
}

async function reservationByNumber(bookingNumber: string) {
  const normalized = bookingNumber.trim().toLocaleUpperCase("de");
  const reservation = (await listReservations()).find((candidate) => candidate.bookingNumber.toLocaleUpperCase("de") === normalized);
  if (!reservation) throw new UserError("Reservierung nicht gefunden.");
  return reservation;
}

function oneActiveItem(reservation: Awaited<ReturnType<typeof reservationByNumber>>) {
  const items = reservation.items;
  if (items.length !== 1) throw new UserError("Diese Reservierung enthält mehrere Zimmer und muss manuell bearbeitet werden.");
  return items[0]!;
}

async function storeProposal(ownerUserId: string, payload: Record<string, unknown>, reservationId?: string): Promise<{ id: string; hash: string; expiresAt: Date }> {
  const kind = payload.kind as PreparedActionView["kind"];
  const hash = actionPayloadHash(payload);
  const expiresAt = new Date(Date.now() + ACTION_TTL_MS);
  return db.transaction(async (tx) => {
    await tx
      .update(schema.aiReceptionActions)
      .set({ status: "invalidated", errorCode: "superseded", updatedAt: new Date() })
      .where(and(
        eq(schema.aiReceptionActions.ownerUserId, ownerUserId),
        eq(schema.aiReceptionActions.kind, kind),
        eq(schema.aiReceptionActions.status, "pending"),
        reservationId ? eq(schema.aiReceptionActions.reservationId, reservationId) : isNull(schema.aiReceptionActions.reservationId),
      ));
    const [action] = await tx
      .insert(schema.aiReceptionActions)
      .values({ ownerUserId, kind, payload, payloadHash: hash, reservationId, expiresAt })
      .returning({ id: schema.aiReceptionActions.id });
    return { id: action!.id, hash, expiresAt };
  });
}

function actionView(action: { id: string; hash: string; expiresAt: Date }, payload: z.infer<typeof createPayloadSchema | typeof updatePayloadSchema | typeof cancelPayloadSchema>): PreparedActionView {
  const guestName = payload.kind === "reservation_create" ? payload.guest.name : payload.guestName;
  return {
    actionId: action.id,
    payloadHash: action.hash,
    kind: payload.kind,
    expiresAt: action.expiresAt.toISOString(),
    guestName,
    ...(payload.kind === "reservation_create" ? {} : { bookingNumber: payload.bookingNumber }),
    arrivalDate: payload.stay.arrivalDate,
    departureDate: payload.stay.departureDate,
    roomNumber: payload.stay.roomNumber,
    roomName: payload.stay.roomName,
    guests: payload.stay.guests,
    totalCents: payload.stay.totalCents,
    total: euro(payload.stay.totalCents),
    changes: payload.kind === "reservation_update" ? payload.changes : [],
    ...(payload.kind === "reservation_cancel" ? { consequence: payload.consequence } : {}),
    requiresExplicitApproval: true,
  };
}

export async function prepareAiReservation(ownerUserId: string, input: z.input<typeof prepareReservationInputSchema>): Promise<PreparedActionView> {
  assertTestMode();
  const values = prepareReservationInputSchema.parse(input);
  assertSyntheticGuest(values.guestEmail);
  const stay = await roomOffer(values.roomNumber, values.guests, values.arrivalDate, values.departureDate);
  await assertRoomAvailable(stay);
  const payload = createPayloadSchema.parse({
    kind: "reservation_create",
    guest: { name: values.guestName, email: values.guestEmail },
    stay: { ...stay, description: "KI-Testreservierung" },
  });
  return actionView(await storeProposal(ownerUserId, payload), payload);
}

export async function searchAiReservation(bookingNumber: string) {
  const reservation = await reservationByNumber(bookingNumber);
  const item = oneActiveItem(reservation);
  return {
    accessMode: "internal" as const,
    bookingNumber: reservation.bookingNumber,
    guestName: reservation.contactName,
    status: reservation.status,
    arrivalDate: item.arrivalDate,
    departureDate: item.departureDate,
    roomNumber: item.roomNumber,
    roomName: item.roomName,
    guests: item.occupancy,
    totalCents: Math.round((item.unitPrice * item.quantity) / 1000),
    total: euro(Math.round((item.unitPrice * item.quantity) / 1000)),
  };
}

export async function prepareAiChange(ownerUserId: string, input: z.input<typeof prepareChangeInputSchema>): Promise<PreparedActionView> {
  assertTestMode();
  const values = prepareChangeInputSchema.parse(input);
  const reservation = await reservationByNumber(values.bookingNumber);
  if (reservation.status !== "confirmed") throw new UserError("Nur bestätigte Reservierungen können geändert werden.");
  const current = oneActiveItem(reservation);
  const arrivalDate = values.arrivalDate ?? current.arrivalDate;
  const departureDate = values.departureDate ?? current.departureDate;
  if (departureDate <= arrivalDate) throw new UserError("Die Abreise muss nach der Anreise liegen.");
  const guests = values.guests ?? current.occupancy;
  const roomNumber = values.roomNumber ?? current.roomNumber;
  const stay = {
    ...(await roomOffer(roomNumber, guests, arrivalDate, departureDate, current.articleId ?? undefined)),
    description: current.description,
  };
  await assertRoomAvailable(stay, reservation.id);
  const currentTotalCents = Math.round((current.unitPrice * current.quantity) / 1000);
  const changes = [
    arrivalDate !== current.arrivalDate ? `Anreise: ${current.arrivalDate} → ${arrivalDate}` : null,
    departureDate !== current.departureDate ? `Abreise: ${current.departureDate} → ${departureDate}` : null,
    guests !== current.occupancy ? `Gäste: ${current.occupancy} → ${guests}` : null,
    roomNumber !== current.roomNumber ? `Zimmer: ${current.roomNumber} → ${roomNumber}` : null,
    stay.totalCents !== currentTotalCents ? `Gesamtpreis: ${euro(currentTotalCents)} → ${euro(stay.totalCents)}` : null,
  ].filter((value): value is string => Boolean(value));
  if (changes.length === 0) throw new UserError("Die vorgeschlagene Änderung entspricht bereits der Reservierung.");
  const payload = updatePayloadSchema.parse({
    kind: "reservation_update",
    reservationId: reservation.id,
    bookingNumber: reservation.bookingNumber,
    contactId: reservation.contactId,
    guestName: reservation.contactName,
    stay,
    changes,
  });
  return actionView(await storeProposal(ownerUserId, payload, reservation.id), payload);
}

export async function prepareAiCancellation(ownerUserId: string, bookingNumber: string): Promise<PreparedActionView> {
  assertTestMode();
  const reservation = await reservationByNumber(bookingNumber);
  if (reservation.status !== "confirmed") throw new UserError("Die Reservierung ist bereits storniert.");
  const item = oneActiveItem(reservation);
  const nights = nightsBetween(item.arrivalDate, item.departureDate);
  const payload = cancelPayloadSchema.parse({
    kind: "reservation_cancel",
    reservationId: reservation.id,
    bookingNumber: reservation.bookingNumber,
    guestName: reservation.contactName,
    stay: {
      roomId: item.roomId,
      roomNumber: item.roomNumber,
      roomName: item.roomName || `Zimmer ${item.roomNumber}`,
      arrivalDate: item.arrivalDate,
      departureDate: item.departureDate,
      guests: item.occupancy,
      nights,
      totalCents: Math.round((item.unitPrice * item.quantity) / 1000),
      description: item.description,
    },
    consequence: "Im PMS sind keine automatisiert auswertbaren Stornierungsgebühren hinterlegt; deshalb wird keine Gebühr genannt.",
  });
  return actionView(await storeProposal(ownerUserId, payload, reservation.id), payload);
}

const databaseActionStore: AiActionStore = {
  async claim(actionId, ownerUserId, payloadHash, now) {
    return db.transaction(async (tx) => {
      const [row] = await tx.select().from(schema.aiReceptionActions).where(eq(schema.aiReceptionActions.id, actionId));
      if (!row) return { state: "missing" } as const;
      if (row.ownerUserId !== ownerUserId) return { state: "forbidden" } as const;
      if (row.payloadHash !== payloadHash || actionPayloadHash(row.payload) !== row.payloadHash) return { state: "invalid" } as const;
      if (row.status === "completed" && row.result) return { state: "completed", result: row.result as AiActionExecutionResult } as const;
      if (row.expiresAt <= now) {
        if (row.status === "pending") await tx.update(schema.aiReceptionActions).set({ status: "expired", updatedAt: now }).where(eq(schema.aiReceptionActions.id, actionId));
        return { state: "expired" } as const;
      }
      if (row.status !== "pending") return { state: "unavailable" } as const;
      const claimed = await tx
        .update(schema.aiReceptionActions)
        .set({ status: "executing", confirmedAt: now, updatedAt: now })
        .where(and(eq(schema.aiReceptionActions.id, actionId), eq(schema.aiReceptionActions.status, "pending")))
        .returning({ id: schema.aiReceptionActions.id });
      if (claimed.length === 0) return { state: "unavailable" } as const;
      return {
        state: "claimed",
        action: { id: row.id, ownerUserId: row.ownerUserId, kind: row.kind, status: "executing", payload: row.payload, payloadHash: row.payloadHash, expiresAt: row.expiresAt },
      } as const;
    });
  },
  async complete(actionId, result, now) {
    await db.update(schema.aiReceptionActions).set({ status: "completed", result, completedAt: now, updatedAt: now }).where(eq(schema.aiReceptionActions.id, actionId));
  },
  async fail(actionId, status, errorCode, now) {
    await db.update(schema.aiReceptionActions).set({ status, errorCode, updatedAt: now }).where(eq(schema.aiReceptionActions.id, actionId));
  },
};

async function validateUnchangedStay(expected: StayPayload, excludeReservationId?: string): Promise<StayPayload> {
  const current = {
    ...(await roomOffer(expected.roomNumber, expected.guests, expected.arrivalDate, expected.departureDate, expected.articleId)),
    description: expected.description,
  };
  if (
    current.roomId !== expected.roomId ||
    current.unitPriceCents !== expected.unitPriceCents ||
    current.totalCents !== expected.totalCents ||
    current.articleId !== expected.articleId
  ) {
    throw new AiActionInvalidatedError("Preis oder Buchungsdetails haben sich geändert. Bitte einen neuen Vorschlag erstellen.", "price_changed");
  }
  await assertRoomAvailable(current, excludeReservationId);
  return current;
}

async function executeAction(action: AiActionRecord): Promise<Omit<AiActionExecutionResult, "actionId" | "status">> {
  if (action.kind === "reservation_create") {
    const payload = createPayloadSchema.parse(action.payload);
    const existing = await db.select({ bookingNumber: schema.pmsReservations.bookingNumber }).from(schema.pmsReservations).where(eq(schema.pmsReservations.createdByAiActionId, action.id));
    if (existing[0]) return { bookingNumber: existing[0].bookingNumber, message: `Reservierung ${existing[0].bookingNumber} wurde bereits erstellt.` };
    const stay = await validateUnchangedStay(payload.stay);
    const contact = await createHabenContact(payload.guest);
    await assertRoomAvailable(stay);
    const reservation = await createReservation(action.ownerUserId, {
      contactId: contact.id,
      items: [{
        roomId: stay.roomId,
        occupancy: stay.guests,
        articleId: stay.articleId,
        unitPrice: stay.unitPriceCents,
        quantity: stay.nights * 1000,
        arrivalDate: stay.arrivalDate,
        departureDate: stay.departureDate,
        description: stay.description,
      }],
    }, { aiActionId: action.id });
    return { bookingNumber: reservation.bookingNumber, message: `Reservierung ${reservation.bookingNumber} wurde erstellt.` };
  }

  if (action.kind === "reservation_update") {
    const payload = updatePayloadSchema.parse(action.payload);
    const stay = await validateUnchangedStay(payload.stay, payload.reservationId);
    try {
      const reservation = await updateReservation(action.ownerUserId, payload.reservationId, {
        contactId: payload.contactId,
        items: [{
          roomId: stay.roomId,
          occupancy: stay.guests,
          articleId: stay.articleId,
          unitPrice: stay.unitPriceCents,
          quantity: stay.nights * 1000,
          arrivalDate: stay.arrivalDate,
          departureDate: stay.departureDate,
          description: stay.description,
        }],
      }, { aiActionId: action.id });
      return { bookingNumber: reservation.bookingNumber, message: `Reservierung ${reservation.bookingNumber} wurde aktualisiert.` };
    } catch (error) {
      const [saved] = await db
        .select({ lastAiActionId: schema.pmsReservations.lastAiActionId })
        .from(schema.pmsReservations)
        .where(eq(schema.pmsReservations.id, payload.reservationId));
      if (saved?.lastAiActionId === action.id) {
        return {
          bookingNumber: payload.bookingNumber,
          message: `Reservierung ${payload.bookingNumber} wurde aktualisiert; der Rechnungsentwurf muss wegen eines Synchronisierungsfehlers später erneut abgeglichen werden.`,
        };
      }
      throw error;
    }
  }

  const payload = cancelPayloadSchema.parse(action.payload);
  const [reservation] = await db.select({ status: schema.pmsReservations.status, lastAiActionId: schema.pmsReservations.lastAiActionId }).from(schema.pmsReservations).where(eq(schema.pmsReservations.id, payload.reservationId));
  if (!reservation) throw new AiActionInvalidatedError("Die Reservierung wurde nicht gefunden.", "reservation_missing");
  if (reservation.status === "canceled" && reservation.lastAiActionId === action.id) {
    return { bookingNumber: payload.bookingNumber, message: `Reservierung ${payload.bookingNumber} wurde bereits storniert.` };
  }
  if (reservation.status !== "confirmed") throw new AiActionInvalidatedError("Die Reservierung ist nicht mehr stornierbar.", "reservation_changed");
  await cancelReservation(action.ownerUserId, payload.reservationId, { aiActionId: action.id });
  return { bookingNumber: payload.bookingNumber, message: `Reservierung ${payload.bookingNumber} wurde storniert.` };
}

export async function confirmAiAction(ownerUserId: string, input: z.input<typeof confirmActionInputSchema>) {
  assertTestMode();
  const values = confirmActionInputSchema.parse(input);
  return confirmPreparedAction({
    store: databaseActionStore,
    execute: executeAction,
    actionId: values.actionId,
    ownerUserId,
    payloadHash: values.payloadHash,
  });
}

export async function cancelAiAction(ownerUserId: string, actionId: string) {
  const result = await db
    .update(schema.aiReceptionActions)
    .set({ status: "canceled", errorCode: "user_canceled", updatedAt: new Date() })
    .where(and(eq(schema.aiReceptionActions.id, actionId), eq(schema.aiReceptionActions.ownerUserId, ownerUserId), eq(schema.aiReceptionActions.status, "pending")))
    .returning({ id: schema.aiReceptionActions.id });
  if (result.length === 0) throw new AiActionConfirmationError("Der Vorschlag kann nicht mehr abgebrochen werden.");
  return { ok: true as const };
}
