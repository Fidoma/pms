import { describe, expect, it } from "vitest";
import { formatRoomCleaning } from "./format.ts";

describe("Zimmerreinigung formatieren", () => {
  it("kennzeichnet Zimmer ohne Protokolleintrag", () => {
    expect(formatRoomCleaning(null, "2026-12-09")).toBe("Noch nicht protokolliert");
  });

  it("zeigt Datum und vergangene Tage", () => {
    expect(formatRoomCleaning("2026-11-18T10:00:00+01:00", "2026-12-09")).toBe("Zuletzt gereinigt: 18.11.2026 · vor 21 Tagen");
  });
});
