// Homework/Hw_3/web/src/env.ts — the build-time environment, parsed with Zod. Only public identifiers live here.
import { z } from 'zod';

const WebEnv = z.object({
  VITE_SENTRY_DSN: z.url().optional(),
  VITE_SENTRY_ENVIRONMENT: z.string().min(1).max(40).default('production'),
});
export type WebEnv = z.infer<typeof WebEnv>;

// A bad value switches Sentry off instead of stopping the page: monitoring must never break the product.
export function readWebEnv(raw: Record<string, unknown>): WebEnv {
  const parsed = WebEnv.safeParse({ VITE_SENTRY_DSN: raw['VITE_SENTRY_DSN'] || undefined, VITE_SENTRY_ENVIRONMENT: raw['VITE_SENTRY_ENVIRONMENT'] || undefined });
  return parsed.success ? parsed.data : { VITE_SENTRY_ENVIRONMENT: 'production' };
}
