import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { count } from "drizzle-orm";
import { db, schema } from "./db.ts";
import { env } from "./env.ts";

let instance: ReturnType<typeof createAuth> | undefined;

function createAuth() {
  const config = env();
  const oidcOnly = config.OIDC_ONLY;
  return betterAuth({
    baseURL: config.BETTER_AUTH_URL!,
    trustedOrigins: [...new Set([config.BETTER_AUTH_URL!, ...config.BETTER_AUTH_TRUSTED_ORIGINS])],
    secret: config.BETTER_AUTH_SECRET!,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    emailAndPassword: { enabled: !oidcOnly, minPasswordLength: 12 },
    rateLimit: { enabled: true, window: 60, max: 20 },
    // Cookies are not scoped by port. Keep the PMS session separate when Haben
    // and PMS are exposed on the same host through different HTTPS ports.
    advanced: { cookiePrefix: "pms" },
    plugins: [
      ...(oidcOnly
        ? [genericOAuth({ config: [{
          providerId: "pocket-id",
          discoveryUrl: config.OIDC_DISCOVERY_URL!,
          clientId: config.OIDC_CLIENT_ID!,
          clientSecret: config.OIDC_CLIENT_SECRET!,
          scopes: ["openid", "profile", "email"],
          pkce: true,
        }] })]
        : []),
      tanstackStartCookies(),
    ],
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (context.path !== "/sign-up/email") return;
        if (oidcOnly) throw new Error("Die lokale Kontoanlage ist im OIDC-Betrieb deaktiviert.");
        const [row] = await db.select({ amount: count() }).from(schema.user);
        if ((row?.amount ?? 0) > 0) throw new Error("Das PMS ist bereits eingerichtet.");
        if (context.headers?.get("x-pms-setup-code") !== env().PMS_SETUP_CODE!) throw new Error("Der Einrichtungscode stimmt nicht.");
      }),
    },
    databaseHooks: {
      account: {
        create: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null } }) },
        update: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null } }) },
      },
    },
  });
}

export function auth() {
  instance ??= createAuth();
  return instance;
}

export function handleAuth(request: Request) {
  if (!env().AUTH_ENABLED) return new Response("Not Found", { status: 404 });
  return auth().handler(request);
}
