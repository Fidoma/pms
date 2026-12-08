import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Field } from "../components/Field.tsx";
import { authClient } from "../lib/auth-client.ts";
import { errorMessage } from "../lib/format.ts";
import { getAuthState } from "../server/functions/auth.ts";

export const Route = createFileRoute("/login")({
  beforeLoad: async () => {
    const state = await getAuthState();
    if (!state.initialized) throw redirect({ to: "/setup" });
    if (state.user) throw redirect({ to: "/" });
    return { oidc: state.oidc };
  },
  component: LoginPage,
});

function LoginPage() {
  const { oidc } = Route.useRouteContext();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.signIn.email({ email: String(form.get("email")), password: String(form.get("password")) });
      if (result.error) throw new Error(result.error.message);
      await router.navigate({ to: "/" });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  async function signInWithOidc() {
    setBusy(true);
    setError(null);
    try {
      const result = await authClient.signIn.oauth2({ providerId: "pocket-id", callbackURL: "/" });
      if (result.error) throw new Error(result.error.message);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return <section className="auth-page"><form className="card auth-card stack" onSubmit={submit}>
    <div className="brand"><span className="brand-mark">P</span>PMS</div>
    <h1>Anmelden</h1>
    {!oidc && <Field label="E-Mail">{(control) => <input {...control} name="email" type="email" required autoComplete="username" />}</Field>}
    {!oidc && <Field label="Passwort">{(control) => <input {...control} name="password" type="password" required autoComplete="current-password" />}</Field>}
    {error && <p className="field-error" role="alert">{error}</p>}
    {oidc
      ? <button className="btn btn-primary" type="button" disabled={busy} onClick={signInWithOidc}>Mit {oidc.displayName} anmelden</button>
      : <button className="btn btn-primary" type="submit" disabled={busy}>Anmelden</button>}
  </form></section>;
}
