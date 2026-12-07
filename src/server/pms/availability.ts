import { and, eq, gt, gte, isNull, lt } from "drizzle-orm";
import { db, schema } from "./database.ts";
import { availabilityInputSchema, publicAvailableRooms, type AvailabilityInput } from "./availability-model.ts";

export { availabilityInputSchema, type AvailabilityInput } from "./availability-model.ts";

/** Liefert ausschließlich freie Zimmer, niemals Gäste-, Reservierungs- oder Rechnungsdaten. */
export async function findAvailableRooms(input: AvailabilityInput) {
  const values = availabilityInputSchema.parse(input);
  const [rooms, occupied] = await Promise.all([
    db
      .select({ id: schema.pmsRooms.id, number: schema.pmsRooms.number, name: schema.pmsRooms.name, capacity: schema.pmsRooms.capacity })
      .from(schema.pmsRooms)
      .where(and(isNull(schema.pmsRooms.archivedAt), gte(schema.pmsRooms.capacity, values.guests))),
    db
      .select({ roomId: schema.pmsReservationItems.roomId })
      .from(schema.pmsReservationItems)
      .innerJoin(schema.pmsReservations, eq(schema.pmsReservationItems.reservationId, schema.pmsReservations.id))
      .where(
        and(
          eq(schema.pmsReservations.status, "confirmed"),
          isNull(schema.pmsReservationItems.canceledAt),
          lt(schema.pmsReservationItems.arrivalDate, values.departureDate),
          gt(schema.pmsReservationItems.departureDate, values.arrivalDate),
        ),
      ),
  ]);
  const availableRooms = publicAvailableRooms(rooms, new Set(occupied.map((row) => row.roomId)));
  if (availableRooms.length === 0) {
    return { ...values, available: false, rooms: [] };
  }
  return { ...values, available: true, rooms: availableRooms };
}

