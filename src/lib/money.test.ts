import { describe, expect, it } from "vitest";
import { grossPrice, parseEuro } from "./money.ts";

describe("Geldbeträge", () => {
  it("liest deutsche Euro-Eingaben centgenau", () => {
    expect(parseEuro("1.234,56")).toBe(123456);
  });

  it("wandelt Nettopreise für eine Bruttorechnung um", () => {
    expect(grossPrice(10_000, 1900, false)).toBe(11_900);
    expect(grossPrice(11_900, 1900, true)).toBe(11_900);
  });
});
