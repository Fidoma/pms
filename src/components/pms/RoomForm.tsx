import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { errorMessage } from "../../lib/format.ts";
import { formatEuroInput, parseEuro } from "../../lib/money.ts";
import type { Notice } from "../../lib/use-action.ts";
import { saveRoom, type getRooms } from "../../server/functions/pms.ts";
import { Field } from "../Field.tsx";

type Room = Awaited<ReturnType<typeof getRooms>>[number];
type RateDraft = { key: number; occupancy: string; unitPrice: string };

export function RoomForm({ room, inDialog = false, onDone }: { room: Room | null; inDialog?: boolean; onDone: (notice: Notice) => void }) {
  const router = useRouter();
  const save = useServerFn(saveRoom);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rates, setRates] = useState<RateDraft[]>(() =>
    room?.rates.length
      ? room.rates.map((rate, index) => ({ key: index + 1, occupancy: String(rate.occupancy), unitPrice: formatEuroInput(rate.unitPrice) }))
      : room
        ? Array.from({ length: room.capacity }, (_, index) => ({ key: index + 1, occupancy: String(index + 1), unitPrice: "" }))
        : [{ key: 1, occupancy: "1", unitPrice: "" }],
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsedRates = rates.map((rate) => ({ occupancy: Number(rate.occupancy), unitPrice: parseEuro(rate.unitPrice) }));
    if (
      parsedRates.some(
        (rate) => !Number.isInteger(rate.occupancy) || rate.occupancy < 1 || rate.occupancy > 100 || rate.unitPrice === null || rate.unitPrice < 0,
      )
    ) {
      setError("Jeder Belegungspreis benötigt eine gültige Personenzahl und einen nicht negativen Preis.");
      return;
    }
    if (new Set(parsedRates.map((rate) => rate.occupancy)).size !== parsedRates.length) {
      setError("Für dieselbe Personenzahl darf nur ein Preis hinterlegt werden.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await save({
        data: {
          id: room?.id ?? null,
          room: {
            number: String(form.get("number") ?? "").trim(),
            name: String(form.get("name") ?? "").trim(),
            rates: parsedRates.map((rate) => ({ occupancy: rate.occupancy, unitPrice: rate.unitPrice! })),
          },
        },
      });
      await router.invalidate();
      onDone({ tone: "ok", text: room ? "Zimmer gespeichert." : "Zimmer angelegt." });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const formName = room ? "Zimmer bearbeiten" : "Neues Zimmer";
  return (
    <form className={`card room-form${inDialog ? " contact-form" : ""}`} onSubmit={onSubmit} aria-label={formName}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{formName}</h2>
      <div className="form-row">
        <Field label="Zimmernummer">
          {(control) => <input {...control} name="number" defaultValue={room?.number ?? ""} maxLength={50} required autoFocus />}
        </Field>
        <Field label="Bezeichnung (optional)">
          {(control) => <input {...control} name="name" defaultValue={room?.name ?? ""} maxLength={100} />}
        </Field>
      </div>
      <section className="room-rate-editor" aria-labelledby="room-rate-heading">
        <div className="room-rate-heading">
          <div>
            <h3 id="room-rate-heading">Preise nach Belegung</h3>
            <p className="small muted">Der passende Preis wird bei einer Reservierung vorgeschlagen und kann dort weiterhin geändert werden.</p>
          </div>
          <button
            type="button"
            className="btn btn-dashed"
            disabled={busy || rates.length >= 100}
            onClick={() =>
              setRates((current) => [
                ...current,
                {
                  key: Math.max(0, ...current.map((rate) => rate.key)) + 1,
                  occupancy: String(Math.min(100, Math.max(1, ...current.map((rate) => Number(rate.occupancy) || 0)) + 1)),
                  unitPrice: "",
                },
              ])
            }
          >
            Preis hinzufügen
          </button>
        </div>
        <div className="room-rate-list">
          {rates.map((rate, index) => (
            <div className="room-rate-row" key={rate.key}>
              <Field label="Personen">
                {(control) => (
                  <input
                    {...control}
                    aria-label={`Personen Preis ${index + 1}`}
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={rate.occupancy}
                    disabled={busy}
                    required
                    onChange={(event) =>
                      setRates((current) => current.map((candidate) => (candidate.key === rate.key ? { ...candidate, occupancy: event.target.value } : candidate)))
                    }
                  />
                )}
              </Field>
              <Field label="Preis pro Nacht">
                {(control) => (
                  <div className="price-input-suffix">
                    <input
                      {...control}
                      aria-label={`Preis ${index + 1} in Euro`}
                      inputMode="decimal"
                      value={rate.unitPrice}
                      disabled={busy}
                      required
                      onChange={(event) =>
                        setRates((current) => current.map((candidate) => (candidate.key === rate.key ? { ...candidate, unitPrice: event.target.value } : candidate)))
                      }
                    />
                    <span>€</span>
                  </div>
                )}
              </Field>
              <button
                type="button"
                className="icon-btn room-rate-remove"
                aria-label={`Belegungspreis ${index + 1} entfernen`}
                disabled={busy || rates.length === 1}
                onClick={() => setRates((current) => current.filter((candidate) => candidate.key !== rate.key))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </section>
      {error && (
        <div className="banner banner-danger" role="alert">
          {error}
        </div>
      )}
      <div className={`actions${inDialog ? " form-footer" : ""}`}>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {room ? "Speichern" : "Anlegen"}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => onDone(null)}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}
