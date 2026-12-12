import { describe, expect, it } from "vitest";
import { duplicateLastPosition, quantityFromDates, type ReservationPositionDraft } from "./ReservationPositions.tsx";

describe("Reservierungsmenge", () => {
  it("berechnet die Anzahl aus Anreise und Abreise", () => {
    expect(quantityFromDates("2027-01-01", "2027-02-01")).toBe("31");
    expect(quantityFromDates("2027-01-10", "2027-01-20")).toBe("10");
  });

  it("lässt unvollständige und umgekehrte Zeiträume leer", () => {
    expect(quantityFromDates("", "2027-01-20")).toBe("");
    expect(quantityFromDates("2027-01-20", "2027-01-10")).toBe("");
  });
});

describe("Reservierungsposition duplizieren", () => {
  it("kopiert alle Werte der letzten Position mit einem neuen Schlüssel", () => {
    const first: ReservationPositionDraft = {
      key: 7,
      roomId: "room-1",
      occupancy: "2",
      articleId: "article-1",
      unitPrice: "129,00",
      quantity: "3",
      arrivalDate: "2027-01-10",
      departureDate: "2027-01-13",
      description: "Balkon",
    };

    const result = duplicateLastPosition([first]);

    expect(result).toEqual([first, { ...first, key: 8 }]);
    expect(result[1]).not.toBe(first);
  });

  it("verändert bei 100 Positionen nichts", () => {
    const positions = Array.from({ length: 100 }, (_, index) => ({
      key: index + 1,
      roomId: "",
      occupancy: "1",
      articleId: "",
      unitPrice: "0,00",
      quantity: "1",
      arrivalDate: "2027-01-10",
      departureDate: "2027-01-11",
      description: "",
    }));

    expect(duplicateLastPosition(positions)).toBe(positions);
  });
});
