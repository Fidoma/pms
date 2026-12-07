import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { count } from "drizzle-orm";
import { db, schema } from "./db.ts";
import { env } from "./env.ts";

let instance: ReturnType<typeof createAuth> | undefined;

function createAuth() {
  return betterAuth({
    baseURL: env().BETTER_AUTH_URL,
    trustedOrigins: [...new Set([env().BETTER_AUTH_URL, ...env().BETTER_AUTH_TRUSTED_ORIGINS])],
    secret: env().BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    rateLimit: { enabled: true, window: 60, max: 20 },
    // Cookies are not scoped by port. Keep the PMS session separate when Haben
    // and PMS are exposed on the same host through different HTTPS ports.
    advanced: { cookiePrefix: "pms" },
    plugins: [tanstackStartCookies()],
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (context.path !== "/sign-up/email") return;
        const [row] = await db.select({ amount: count() }).from(schema.user);
        if ((row?.amount ?? 0) > 0) throw new Error("Das PMS ist bereits eingerichtet.");
        if (context.headers?.get("x-pms-setup-code") !== env().PMS_SETUP_CODE) throw new Error("Der Einrichtungscode stimmt nicht.");
      }),
    },
  });
}

export function auth() {
  instance ??= createAuth();
  return instance;
}

export function handleAuth(request: Request) {
  return auth().handler(request);
}
