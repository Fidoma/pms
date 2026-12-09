import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeaders, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import { auth } from "./auth.ts";
import { env } from "./env.ts";
import { safeMessage } from "./errors.ts";

export const localUser: {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  createdAt: Date;
  updatedAt: Date;
} = {
  id: "local",
  name: "Lokaler Zugriff",
  email: "local@pms.invalid",
  emailVerified: true,
  image: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

export const documentNoCacheMiddleware = createMiddleware({ type: "request" }).server(async ({ next }) => {
  setResponseHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  setResponseHeader("Pragma", "no-cache");
  return next();
});

export const authMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
  if (!env().AUTH_ENABLED) return next({ context: { user: localUser } });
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
