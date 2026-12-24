// Homework/Hw_3/api/src/config.ts — the environment, parsed once. No default for a secret.
import { z } from 'zod';

const Env = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3008),
  NODE_ENV: z.string().default('development'),
  // Bearer token that may record a match result. Without it, recording is switched off (503), never open.
  ADMIN_TOKEN: z.string().min(16, 'ADMIN_TOKEN must be at least 16 characters.').optional(),
  // folder with the built web app (web/dist); when set, the API serves it, so one service is the whole site
  WEB_DIST: z.string().min(1).optional(),
});
export type Config = z.infer<typeof Env>;

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = Env.safeParse({
    PORT: env['PORT'] || undefined,
    NODE_ENV: env['NODE_ENV'] || undefined,
    ADMIN_TOKEN: env['ADMIN_TOKEN'] || undefined,
    WEB_DIST: env['WEB_DIST'] || undefined,
  });
  if (!parsed.success) throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return parsed.data;
}
