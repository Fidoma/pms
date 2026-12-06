import { describe, expect, it } from "vitest";
import { formatEuroInput, formatMillis, grossPrice, parseEuro, parseMillis } from "./money.ts";

describe("Geldbeträge", () => {
  it("liest deutsche Euro-Eingaben centgenau", () => {
    expect(parseEuro("1.234,56")).toBe(123456);
    expect(formatEuroInput(9_950)).toBe("99,50");
  });

  it("wandelt Nettopreise für eine Bruttorechnung um", () => {
    expect(grossPrice(10_000, 1900, false)).toBe(11_900);
    expect(grossPrice(11_900, 1900, true)).toBe(11_900);
  });

  it("liest und formatiert Mengen in Tausendsteln", () => {
    expect(parseMillis("10")).toBe(10_000);
    expect(parseMillis("1,5")).toBe(1_500);
    expect(formatMillis(1_500)).toBe("1,5");
  });
});
