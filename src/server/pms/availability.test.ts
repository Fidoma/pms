import { describe, expect, it } from "vitest";
import { availabilityInputSchema, publicAvailableRooms } from "./availability-model.ts";

describe("KI-Zimmerverfügbarkeit", () => {
  it("gibt nur öffentliche Daten freier Zimmer aus", () => {
    const rooms = [
      { id: "frei", number: "1", name: "Garten", capacity: 2 },
      { id: "belegt", number: "2", name: "Hof", capacity: 3 },
    ];
    expect(publicAvailableRooms(rooms, new Set(["belegt"]))).toEqual([{ number: "1", name: "Garten", capacity: 2 }]);
  });

  it("weist ungültige Aufenthaltszeiträume zurück", () => {
    expect(() => availabilityInputSchema.parse({ arrivalDate: "2027-01-03", departureDate: "2027-01-03", guests: 1 })).toThrow();
  });

  it("akzeptiert Zimmerausschlüsse für einen Mehrzimmervergleich", () => {
    expect(
      availabilityInputSchema.parse({ arrivalDate: "2027-01-03", departureDate: "2027-01-04", guests: 1, excludeRoomNumbers: ["1"] }),
    ).toMatchObject({ excludeRoomNumbers: ["1"] });
  });
});
