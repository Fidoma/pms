import { describe, expect, it } from "vitest";
import { formatBookingNumber, validBookingNumberFormat } from "./booking-number.ts";

describe("fortlaufende Buchungsnummer", () => {
  it("ersetzt Jahr und vierstelligen Zähler", () => {
    expect(formatBookingNumber("yyyy-0001", 1, 2026)).toBe("2026-0001");
    expect(formatBookingNumber("yyyy-0001", 42, 2026)).toBe("2026-0042");
  });

  it("unterstützt ein zweistelliges Jahr und Präfix", () => {
    expect(formatBookingNumber("pms-yy-01", 7, 2026)).toBe("pms-26-07");
  });

  it("lässt den Zähler über seine Mindestbreite hinaus wachsen", () => {
    expect(formatBookingNumber("PMS-01", 123, 2026)).toBe("PMS-123");
  });

  it("lehnt Formate ohne abschließenden Zähler ab", () => {
    expect(validBookingNumberFormat("PMS-yyyy")).toBe(false);
    expect(validBookingNumberFormat("PMS yyyy 0001")).toBe(false);
    expect(validBookingNumberFormat("PMS-yyyy-0001")).toBe(true);
  });
});
