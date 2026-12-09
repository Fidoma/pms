import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { count } from "drizzle-orm";
import { auth } from "../auth.ts";
import { db, schema } from "../db.ts";
import { env } from "../env.ts";
import { authMiddleware, localUser } from "../middleware.ts";

export const getAuthState = createServerFn({ method: "GET" }).handler(async () => {
  const config = env();
  if (!config.AUTH_ENABLED) {
    return { initialized: true, user: localUser, oidc: null, authenticationEnabled: false };
  }
  const [[row], session] = await Promise.all([
    db.select({ amount: count() }).from(schema.user),
    auth().api.getSession({ headers: getRequestHeaders() }),
  ]);
  return {
    initialized: config.OIDC_ONLY || (row?.amount ?? 0) > 0,
    user: session?.user ?? null,
    oidc: config.OIDC_ONLY ? { displayName: config.OIDC_DISPLAY_NAME } : null,
    authenticationEnabled: true,
  };
});

export const getIntegrationConfig = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(() => ({ habenUrl: env().HABEN_WEB_URL, authenticationEnabled: env().AUTH_ENABLED }));
