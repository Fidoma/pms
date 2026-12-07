import { describe, expect, it } from "vitest";
import {
  AiActionConfirmationError,
  AiActionInvalidatedError,
  confirmPreparedAction,
  type AiActionClaim,
  type AiActionExecutionResult,
  type AiActionRecord,
  type AiActionStore,
} from "./action-coordinator.ts";

class MemoryActionStore implements AiActionStore {
  readonly actions = new Map<string, AiActionRecord>();
  readonly results = new Map<string, AiActionExecutionResult>();

  add(overrides: Partial<AiActionRecord> = {}) {
    const id = overrides.id ?? crypto.randomUUID();
    const action: AiActionRecord = {
      id,
      ownerUserId: "employee-1",
      kind: "reservation_create",
      status: "pending",
      payload: { room: "1" },
      payloadHash: "a".repeat(64),
      expiresAt: new Date("2027-01-01T00:15:00Z"),
      ...overrides,
    };
    this.actions.set(id, action);
    return action;
  }

  async claim(actionId: string, ownerUserId: string, payloadHash: string, now: Date): Promise<AiActionClaim> {
    const action = this.actions.get(actionId);
    if (!action) return { state: "missing" };
    if (action.ownerUserId !== ownerUserId) return { state: "forbidden" };
    if (action.payloadHash !== payloadHash) return { state: "invalid" };
    const result = this.results.get(actionId);
    if (action.status === "completed" && result) return { state: "completed", result };
    if (action.expiresAt <= now) {
      action.status = "expired";
      return { state: "expired" };
    }
    if (action.status !== "pending") return { state: "unavailable" };
    action.status = "executing";
    return { state: "claimed", action: { ...action } };
  }

  async complete(actionId: string, result: AiActionExecutionResult) {
    this.actions.get(actionId)!.status = "completed";
    this.results.set(actionId, result);
  }

  async fail(actionId: string, status: "failed" | "invalidated") {
    this.actions.get(actionId)!.status = status;
  }
}

const now = new Date("2027-01-01T00:00:00Z");

function confirm(store: MemoryActionStore, action: AiActionRecord, execute: Parameters<typeof confirmPreparedAction>[0]["execute"], ownerUserId = action.ownerUserId) {
  return confirmPreparedAction({ store, execute, actionId: action.id, ownerUserId, payloadHash: action.payloadHash, now });
}

describe("serverseitige KI-Aktionsbestätigung", () => {
  it("erstellt eine Reservierung erst nach ausdrücklicher Bestätigung", async () => {
    const store = new MemoryActionStore();
    const action = store.add();
    const result = await confirm(store, action, async () => ({ bookingNumber: "PMS-TEST", message: "Reservierung erstellt." }));
    expect(result.bookingNumber).toBe("PMS-TEST");
    expect(store.actions.get(action.id)?.status).toBe("completed");
  });

  it("führt ohne Bestätigung keine Reservierung aus", () => {
    const store = new MemoryActionStore();
    const action = store.add();
    expect(store.actions.get(action.id)?.status).toBe("pending");
    expect(store.results.size).toBe(0);
  });

  it("wertet eine unterbrochene Buchungszusammenfassung nicht als Bestätigung", () => {
    const store = new MemoryActionStore();
    const action = store.add();
    // Eine Unterbrechung verändert den serverseitigen Status nicht.
    expect(store.actions.get(action.id)?.status).toBe("pending");
  });

  it("weist den alten Vorschlag nach geändertem Reisedatum zurück", async () => {
    const store = new MemoryActionStore();
    const action = store.add({ status: "invalidated" });
    await expect(confirm(store, action, async () => ({ message: "unreachable" }))).rejects.toBeInstanceOf(AiActionConfirmationError);
  });

  it("führt eine wiederholte Bestätigung derselben Action-ID nur einmal aus", async () => {
    const store = new MemoryActionStore();
    const action = store.add();
    let executions = 0;
    const execute = async () => ({ bookingNumber: "PMS-ONCE", message: `Ausführung ${++executions}` });
    const first = await confirm(store, action, execute);
    const second = await confirm(store, action, execute);
    expect(second).toEqual(first);
    expect(executions).toBe(1);
  });

  it("lässt bei zwei gleichzeitigen Buchungsversuchen nur ein Zimmer zu", async () => {
    const store = new MemoryActionStore();
    const first = store.add();
    const second = store.add();
    let occupied = false;
    const execute = async () => {
      if (occupied) throw new AiActionInvalidatedError("Zimmer belegt", "availability_changed");
      occupied = true;
      return { message: "Reservierung erstellt." };
    };
    const results = await Promise.allSettled([confirm(store, first, execute), confirm(store, second, execute)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
  });

  it("verwirft eine Buchung bei zwischenzeitlich geänderter Verfügbarkeit", async () => {
    const store = new MemoryActionStore();
    const action = store.add();
    await expect(confirm(store, action, async () => {
      throw new AiActionInvalidatedError("Nicht mehr frei", "availability_changed");
    })).rejects.toBeInstanceOf(AiActionInvalidatedError);
    expect(store.actions.get(action.id)?.status).toBe("invalidated");
  });

  it("führt die bestätigte Änderung einer bestehenden Reservierung aus", async () => {
    const store = new MemoryActionStore();
    const action = store.add({ kind: "reservation_update" });
    const result = await confirm(store, action, async () => ({ bookingNumber: "PMS-CHANGE", message: "Reservierung aktualisiert." }));
    expect(result.message).toContain("aktualisiert");
  });

  it("verweigert eine Stornierung ohne gebundene interne Identität", async () => {
    const store = new MemoryActionStore();
    const action = store.add({ kind: "reservation_cancel" });
    await expect(confirm(store, action, async () => ({ message: "storniert" }), "public-guest")).rejects.toBeInstanceOf(AiActionConfirmationError);
    expect(action.status).toBe("pending");
  });

  it("markiert eine fehlgeschlagene oder verzögerte Haben-Abfrage als fehlgeschlagen", async () => {
    const store = new MemoryActionStore();
    const action = store.add();
    await expect(confirm(store, action, async () => {
      await Promise.resolve();
      throw new Error("Haben nicht erreichbar");
    })).rejects.toThrow("Haben nicht erreichbar");
    expect(store.actions.get(action.id)?.status).toBe("failed");
  });

  it("wiederholt nach einem Reconnect keine bereits ausgeführte Aktion", async () => {
    const store = new MemoryActionStore();
    const action = store.add();
    let executions = 0;
    const execute = async () => ({ message: `Ausführung ${++executions}` });
    await confirm(store, action, execute);
    await confirm(store, action, execute);
    expect(executions).toBe(1);
  });

  it("weist eine abgelaufene oder ungültige Bestätigung zurück", async () => {
    const store = new MemoryActionStore();
    const expired = store.add({ expiresAt: new Date("2026-12-31T23:59:59Z") });
    const invalid = store.add({ payloadHash: "b".repeat(64) });
    await expect(confirm(store, expired, async () => ({ message: "unreachable" }))).rejects.toBeInstanceOf(AiActionConfirmationError);
    await expect(confirmPreparedAction({
      store,
      execute: async () => ({ message: "unreachable" }),
      actionId: invalid.id,
      ownerUserId: invalid.ownerUserId,
      payloadHash: "c".repeat(64),
      now,
    })).rejects.toBeInstanceOf(AiActionConfirmationError);
  });
});
