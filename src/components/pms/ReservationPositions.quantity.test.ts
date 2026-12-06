import { describe, expect, it } from "vitest";
import { quantityFromDates } from "./ReservationPositions.tsx";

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
