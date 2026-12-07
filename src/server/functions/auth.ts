import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { count } from "drizzle-orm";
import { auth } from "../auth.ts";
import { db, schema } from "../db.ts";
import { env } from "../env.ts";
import { authMiddleware } from "../middleware.ts";

export const getAuthState = createServerFn({ method: "GET" }).handler(async () => {
  const [[row], session] = await Promise.all([
    db.select({ amount: count() }).from(schema.user),
    auth().api.getSession({ headers: getRequestHeaders() }),
  ]);
  return { initialized: (row?.amount ?? 0) > 0, user: session?.user ?? null };
});

export const getIntegrationConfig = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(() => ({ habenUrl: env().HABEN_WEB_URL, aiReceptionConfigured: Boolean(env().OPENAI_API_KEY) }));
