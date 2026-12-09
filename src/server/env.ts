import { z } from "zod";

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => value === "" ? undefined : value, schema.optional());

const schema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  BETTER_AUTH_SECRET: optional(z.string().min(32)),
  BETTER_AUTH_URL: optional(z.string().url()),
  BETTER_AUTH_TRUSTED_ORIGINS: z
    .string()
    .optional()
    .transform((value) => value?.split(",").map((origin) => origin.trim()).filter(Boolean) ?? [])
    .pipe(z.array(z.string().url())),
  PMS_SETUP_CODE: optional(z.string().min(8)),
  PMS_INTEGRATION_TOKEN: optional(z.string().min(32)),
  HABEN_API_URL: z.string().url(),
  HABEN_API_HOST: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  HABEN_API_TOKEN: z.string().min(8),
  HABEN_WEB_URL: z.string().url(),
  OIDC_ONLY: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  OIDC_DISCOVERY_URL: optional(z.string().url()),
  OIDC_CLIENT_ID: optional(z.string().min(2)),
  OIDC_CLIENT_SECRET: optional(z.string().min(16)),
  OIDC_DISPLAY_NAME: z.string().default("Pocket ID"),
}).superRefine((value, context) => {
  if (!value.AUTH_ENABLED) return;
  for (const key of ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "PMS_SETUP_CODE", "PMS_INTEGRATION_TOKEN"] as const) {
    if (!value[key]) context.addIssue({ code: "custom", path: [key], message: `${key} fehlt bei aktivierter Authentifizierung.` });
  }
  if (!value.OIDC_ONLY) return;
  for (const key of ["OIDC_DISCOVERY_URL", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET"] as const) {
    if (!value[key]) context.addIssue({ code: "custom", path: [key], message: `${key} fehlt im OIDC-Betrieb.` });
  }
});

let cached: z.output<typeof schema> | undefined;

export function env() {
  cached ??= schema.parse(process.env);
  return cached;
}
