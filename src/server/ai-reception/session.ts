import { createHash } from "node:crypto";
import { env } from "../env.ts";
import { UserError } from "../errors.ts";

type ClientSecretResponse = {
  value?: string;
  expires_at?: number;
};

export async function createRealtimeClientSecret(userId: string) {
  const configuration = env();
  if (!configuration.OPENAI_API_KEY) throw new UserError("Die KI-Rezeption ist noch nicht konfiguriert.");

  const safetyIdentifier = createHash("sha256").update(userId).digest("hex");
  const response = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Bearer ${configuration.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
      "OpenAI-Safety-Identifier": safetyIdentifier,
    },
    body: JSON.stringify({
      session: {
        type: "realtime",
        model: configuration.OPENAI_REALTIME_MODEL,
        audio: { output: { voice: configuration.OPENAI_REALTIME_VOICE } },
      },
    }),
  });
  if (!response.ok) throw new UserError("Die Sprachsitzung konnte nicht gestartet werden.");

  const secret = (await response.json()) as ClientSecretResponse;
  if (!secret.value || !secret.expires_at || secret.expires_at * 1000 <= Date.now()) {
    throw new UserError("OpenAI hat keinen gültigen Sitzungsschlüssel geliefert.");
  }
  return {
    clientSecret: secret.value,
    expiresAt: secret.expires_at,
    model: configuration.OPENAI_REALTIME_MODEL,
    voice: configuration.OPENAI_REALTIME_VOICE,
    writeMode: configuration.AI_RECEPTION_WRITE_MODE,
  };
}
