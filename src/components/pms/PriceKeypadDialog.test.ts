import { describe, expect, it } from "vitest";
import { enterPriceKey } from "./PriceKeypadDialog.tsx";

describe("Preis-Zahlenfeld", () => {
  it("ersetzt den bisherigen Preis mit der ersten Zahl", () => {
    expect(enterPriceKey("50,00", "9", true)).toEqual({ value: "9", replaceCurrent: false });
  });

  it("erfasst einen Preis mit höchstens zwei Nachkommastellen", () => {
    let entry = enterPriceKey("", "9", false);
    entry = enterPriceKey(entry.value, "decimal", entry.replaceCurrent);
    entry = enterPriceKey(entry.value, "9", entry.replaceCurrent);
    entry = enterPriceKey(entry.value, "9", entry.replaceCurrent);
    expect(enterPriceKey(entry.value, "8", entry.replaceCurrent).value).toBe("9,99");
  });

  it("unterstützt Löschen und Zurücksetzen", () => {
    expect(enterPriceKey("99,50", "backspace", false).value).toBe("99,5");
    expect(enterPriceKey("99,50", "clear", false).value).toBe("");
  });
});
