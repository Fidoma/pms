import { ZodError } from "zod";

export class UserError extends Error {}

export function isUniqueViolation(error: unknown, constraint: string) {
  const pg = (error as { cause?: { code?: string; constraint_name?: string } } | null)?.cause;
  return pg?.code === "23505" && pg.constraint_name === constraint;
}

export function safeMessage(error: unknown) {
  if (error instanceof UserError) return error.message;
  if (error instanceof ZodError) return error.issues.map((issue) => issue.message).join("; ");
  console.error("Unerwarteter PMS-Fehler", error);
  return "Interner Fehler. Details stehen im Server-Log.";
}
