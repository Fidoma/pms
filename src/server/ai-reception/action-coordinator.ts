export type AiActionKind = "reservation_create" | "reservation_update" | "reservation_cancel";
export type AiActionStatus = "pending" | "executing" | "completed" | "canceled" | "expired" | "invalidated" | "failed";

export type AiActionRecord = {
  id: string;
  ownerUserId: string;
  kind: AiActionKind;
  status: AiActionStatus;
  payload: Record<string, unknown>;
  payloadHash: string;
  expiresAt: Date;
};

export type AiActionExecutionResult = {
  actionId: string;
  status: "completed";
  message: string;
  bookingNumber?: string;
};

export type AiActionClaim =
  | { state: "claimed"; action: AiActionRecord }
  | { state: "completed"; result: AiActionExecutionResult }
  | { state: "missing" | "forbidden" | "expired" | "unavailable" | "invalid" };

export interface AiActionStore {
  claim(actionId: string, ownerUserId: string, payloadHash: string, now: Date): Promise<AiActionClaim>;
  complete(actionId: string, result: AiActionExecutionResult, now: Date): Promise<void>;
  fail(actionId: string, status: "failed" | "invalidated", errorCode: string, now: Date): Promise<void>;
}

export class AiActionConfirmationError extends Error {}

export class AiActionInvalidatedError extends Error {
  readonly code: string;

  constructor(message: string, code = "proposal_changed") {
    super(message);
    this.code = code;
  }
}

export async function confirmPreparedAction({
  store,
  execute,
  actionId,
  ownerUserId,
  payloadHash,
  now = new Date(),
}: {
  store: AiActionStore;
  execute: (action: AiActionRecord) => Promise<Omit<AiActionExecutionResult, "actionId" | "status">>;
  actionId: string;
  ownerUserId: string;
  payloadHash: string;
  now?: Date;
}): Promise<AiActionExecutionResult> {
  const claim = await store.claim(actionId, ownerUserId, payloadHash, now);
  if (claim.state === "completed") return claim.result;
  if (claim.state !== "claimed") {
    const messages: Record<Exclude<AiActionClaim["state"], "claimed" | "completed">, string> = {
      missing: "Der Buchungsvorschlag wurde nicht gefunden.",
      forbidden: "Der Buchungsvorschlag gehört nicht zu dieser Anmeldung.",
      expired: "Der Buchungsvorschlag ist abgelaufen. Bitte neu vorbereiten.",
      unavailable: "Der Buchungsvorschlag wird bereits verarbeitet oder ist nicht mehr bestätigbar.",
      invalid: "Der Buchungsvorschlag ist beschädigt oder wurde verändert.",
    };
    throw new AiActionConfirmationError(messages[claim.state]);
  }

  try {
    const execution = await execute(claim.action);
    const result: AiActionExecutionResult = { actionId, status: "completed", ...execution };
    await store.complete(actionId, result, new Date());
    return result;
  } catch (error) {
    if (error instanceof AiActionInvalidatedError) {
      await store.fail(actionId, "invalidated", error.code, new Date());
    } else {
      await store.fail(actionId, "failed", "execution_failed", new Date());
    }
    throw error;
  }
}
