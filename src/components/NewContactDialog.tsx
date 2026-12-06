import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { saveHabenContact } from "../server/functions/contacts.ts";
import { errorMessage } from "../lib/format.ts";
import { Field } from "./Field.tsx";
import { FormDialog } from "./pms/FormDialog.tsx";

export function NewContactDialog({
  name,
  onSaved,
  onClose,
}: {
  rolle: "kunde" | "lieferant";
  name: string | null;
  onSaved: (saved: { id: string; name: string }) => void;
  onPickExisting: (id: string) => void;
  onClose: () => void;
}) {
  const save = useServerFn(saveHabenContact);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setError(null), [name]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const saved = await save({ data: {
        name: String(form.get("name")),
        email: String(form.get("email")),
        strasse: String(form.get("strasse")),
        plz: String(form.get("plz")),
        ort: String(form.get("ort")),
        land: String(form.get("land") || "DE"),
      } });
      onSaved(saved);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog open={name !== null} title="Neuen Kunden in Haben anlegen" onClose={onClose}>
      <form className="card contact-form" onSubmit={submit}>
        <Field label="Name">{(control) => <input {...control} name="name" defaultValue={name ?? ""} required autoFocus />}</Field>
        <Field label="E-Mail">{(control) => <input {...control} name="email" type="email" />}</Field>
        <Field label="Straße">{(control) => <input {...control} name="strasse" />}</Field>
        <div className="form-row">
          <Field label="PLZ">{(control) => <input {...control} name="plz" />}</Field>
          <Field label="Ort">{(control) => <input {...control} name="ort" />}</Field>
          <Field label="Land">{(control) => <input {...control} name="land" defaultValue="DE" maxLength={2} />}</Field>
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>In Haben anlegen</button>
        </div>
      </form>
    </FormDialog>
  );
}
