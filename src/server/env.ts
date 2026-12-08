import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  BETTER_AUTH_TRUSTED_ORIGINS: z
    .string()
    .optional()
    .transform((value) => value?.split(",").map((origin) => origin.trim()).filter(Boolean) ?? [])
    .pipe(z.array(z.string().url())),
  PMS_SETUP_CODE: z.string().min(8),
  PMS_INTEGRATION_TOKEN: z.string().min(32),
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
  OIDC_DISCOVERY_URL: z.string().url().optional(),
  OIDC_CLIENT_ID: z.string().min(2).optional(),
  OIDC_CLIENT_SECRET: z.string().min(16).optional(),
  OIDC_DISPLAY_NAME: z.string().default("Pocket ID"),
}).superRefine((value, context) => {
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
