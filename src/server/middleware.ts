import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeaders, setResponseStatus } from "@tanstack/react-start/server";
import { auth } from "./auth.ts";
import { safeMessage } from "./errors.ts";

export const authMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    const session = await auth().api.getSession({ headers: getRequestHeaders() });
    if (!session) {
      setResponseStatus(401);
      throw new Error("Nicht angemeldet. Bitte neu anmelden.");
    }
    return await next({ context: { user: session.user } });
  } catch (error) {
    if (error instanceof Error && error.message === "Nicht angemeldet. Bitte neu anmelden.") throw error;
    throw new Error(safeMessage(error));
  }
});
