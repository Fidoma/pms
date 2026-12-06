import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Field } from "../components/Field.tsx";
import { authClient } from "../lib/auth-client.ts";
import { errorMessage } from "../lib/format.ts";
import { getAuthState } from "../server/functions/auth.ts";

export const Route = createFileRoute("/setup")({
  beforeLoad: async () => {
    const state = await getAuthState();
    if (state.initialized) throw redirect({ to: state.user ? "/" : "/login" });
  },
  component: SetupPage,
});

function SetupPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.signUp.email({
        name: String(form.get("name")), email: String(form.get("email")), password: String(form.get("password")),
        fetchOptions: { headers: { "x-pms-setup-code": String(form.get("setupCode")) } },
      });
      if (result.error) throw new Error(result.error.message);
      await router.navigate({ to: "/" });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return <section className="auth-page"><form className="card auth-card stack" onSubmit={submit}>
    <div className="brand"><span className="brand-mark">P</span>PMS</div>
    <h1>PMS einrichten</h1>
    <p className="muted">Der Einrichtungscode steht in der Umgebungsvariable <code>PMS_SETUP_CODE</code>.</p>
    <Field label="Einrichtungscode">{(control) => <input {...control} name="setupCode" required autoComplete="off" />}</Field>
    <Field label="Name">{(control) => <input {...control} name="name" required autoComplete="name" />}</Field>
    <Field label="E-Mail">{(control) => <input {...control} name="email" type="email" required autoComplete="email" />}</Field>
    <Field label="Passwort (mindestens 12 Zeichen)">{(control) => <input {...control} name="password" type="password" required minLength={12} autoComplete="new-password" />}</Field>
    {error && <p className="field-error" role="alert">{error}</p>}
    <button className="btn btn-primary" type="submit" disabled={busy}>Konto anlegen</button>
  </form></section>;
}
