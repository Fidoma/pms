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
  const excludedRoomNumbers = new Set(values.excludeRoomNumbers?.map((number) => number.toLocaleLowerCase("de")) ?? []);
  const availableRooms = publicAvailableRooms(
    rooms.filter((room) => !excludedRoomNumbers.has(room.number.toLocaleLowerCase("de"))),
    new Set(occupied.map((row) => row.roomId)),
  );
  const { excludeRoomNumbers: _excludedRoomNumbers, ...query } = values;
  if (availableRooms.length === 0) {
    return { ...query, available: false, rooms: [] };
  }
  return { ...query, available: true, rooms: availableRooms };
}

