import { describe, expect, it } from "vitest";
import { formatDate, formatRoomCleaning, parseDate } from "./format.ts";

describe("Zimmerreinigung formatieren", () => {
  it("kennzeichnet Zimmer ohne Protokolleintrag", () => {
    expect(formatRoomCleaning(null, "2026-12-09")).toBe("Noch nicht protokolliert");
  });

  it("zeigt Datum und vergangene Tage", () => {
    expect(formatRoomCleaning("2026-11-18T10:00:00+01:00", "2026-12-09")).toBe("Zuletzt gereinigt: 18.11.2026 · vor 21 Tagen");
  });
});

describe("konfigurierbares Datumsformat", () => {
  it("formatiert ISO-Daten in allen unterstützten Formaten", () => {
    expect(formatDate("2026-12-31", "DD.MM.YYYY")).toBe("31.12.2026");
    expect(formatDate("2026-12-31", "MM/DD/YYYY")).toBe("12/31/2026");
    expect(formatDate("2026-12-31", "YYYY-MM-DD")).toBe("2026-12-31");
  });

  it("wandelt gültige Eingaben wieder in ISO-Daten um", () => {
    expect(parseDate("31.12.2026", "DD.MM.YYYY")).toBe("2026-12-31");
    expect(parseDate("12/31/2026", "MM/DD/YYYY")).toBe("2026-12-31");
    expect(parseDate("2026-12-31", "YYYY-MM-DD")).toBe("2026-12-31");
  });

  it("weist ungültige Kalendertage zurück", () => {
    expect(parseDate("31.02.2026", "DD.MM.YYYY")).toBeNull();
    expect(parseDate("02/29/2026", "MM/DD/YYYY")).toBeNull();
  });
});
