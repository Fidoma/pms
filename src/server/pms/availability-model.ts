import { z } from "zod";

const isoDateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Bitte ein gültiges Datum im Format JJJJ-MM-TT angeben.");

export const availabilityInputSchema = z
  .object({
    arrivalDate: isoDateSchema,
    departureDate: isoDateSchema,
    guests: z.number().int().min(1).max(100),
    excludeRoomNumbers: z.array(z.string().trim().min(1).max(50)).max(100).nullable().default(null),
  })
  .refine((input) => input.departureDate > input.arrivalDate, {
    message: "Die Abreise muss nach der Anreise liegen.",
    path: ["departureDate"],
  });

export type AvailabilityInput = z.input<typeof availabilityInputSchema>;

type AvailabilityRoom = {
  id: string;
  number: string;
  name: string;
  capacity: number;
};

/** Reduziert das interne Belegungsmodell auf Daten, die ein Gast sehen darf. */
export function publicAvailableRooms(rooms: AvailabilityRoom[], occupiedRoomIds: ReadonlySet<string>) {
  return rooms
    .filter((room) => !occupiedRoomIds.has(room.id))
    .map(({ number, name, capacity }) => ({ number, name, capacity }));
}
