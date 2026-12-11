// Exercise/Ex_1/src/config.ts — every setting comes from the environment, is checked once at start-up, and never has a secret default.
import { z } from 'zod';

const optional = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const EnvSchema = z.object({
  NODE_ENV: optional,
  PORT: z.coerce.number().int().min(1).max(65535).default(3006),
  // the message is set on the type too: in Zod 4 a missing variable fails the type check, before .min() runs
  MONGODB_URI: z
    .string({ error: 'MONGODB_URI is missing. Copy .env.example to .env and set it.' })
    .trim()
    .min(1, { error: 'MONGODB_URI is missing. Copy .env.example to .env and set it.' }),
  CLIENT_ORIGIN: optional,
  FIREBASE_PROJECT_ID: optional,
  // S3-compatible object storage: Cloudflare R2, AWS S3, or any S3 API
  S3_ENDPOINT: optional,
  S3_REGION: optional,
  S3_BUCKET: optional,
  S3_ACCESS_KEY_ID: optional,
  S3_SECRET_ACCESS_KEY: optional,
  S3_FORCE_PATH_STYLE: optional,
  CDN_BASE_URL: optional,
  // Pusher Channels (server side: these are secrets)
  PUSHER_APP_ID: optional,
  PUSHER_KEY: optional,
  PUSHER_SECRET: optional,
  PUSHER_CLUSTER: optional,
  PUSHER_HOST: optional,
  PUSHER_PORT: optional,
  PUSHER_USE_TLS: optional,
});

export interface StorageConfig {
  endpoint: string | undefined;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  publicBaseUrl: string;
}

export interface PusherConfig {
  appId: string;
  key: string;
  secret: string;
  cluster: string;
  host: string | undefined;
  port: string | undefined;
  useTLS: boolean;
}

export interface Config {
  port: number;
  mongoUri: string;
  clientOrigin: string;
  firebaseProjectId: string | undefined;
  storage: StorageConfig | undefined;
  pusher: PusherConfig | undefined;
}

export const DEV_CLIENT_ORIGIN = 'http://localhost:5173';

// Throws with every problem listed. A half-configured service is an error, not "off": four of the five storage
// settings almost always means a typo in the fifth.
export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => issue.message).join('\n'));
  const e = parsed.data;
  const production = e.NODE_ENV === 'production';
  const problems: string[] = [];

  if (production && !e.CLIENT_ORIGIN) problems.push('CLIENT_ORIGIN is missing: in production it must name the one browser origin that may call the API.');
  if (production && !e.FIREBASE_PROJECT_ID) problems.push('FIREBASE_PROJECT_ID is missing: without it no ID token can be verified.');

  const storageKeys = [e.S3_BUCKET, e.S3_ACCESS_KEY_ID, e.S3_SECRET_ACCESS_KEY, e.CDN_BASE_URL];
  const someStorage = storageKeys.some((value) => value !== undefined);
  const allStorage = storageKeys.every((value) => value !== undefined);
  if (someStorage && !allStorage) problems.push('Storage is half configured: S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and CDN_BASE_URL go together.');
  if (e.CDN_BASE_URL && !/^https?:\/\/[^/]+(\/.*)?$/.test(e.CDN_BASE_URL)) problems.push('CDN_BASE_URL must be an http(s) URL.');
  if (production && e.CDN_BASE_URL?.startsWith('http://')) problems.push('CDN_BASE_URL must use https in production.');

  const pusherKeys = [e.PUSHER_APP_ID, e.PUSHER_KEY, e.PUSHER_SECRET];
  const somePusher = pusherKeys.some((value) => value !== undefined);
  const allPusher = pusherKeys.every((value) => value !== undefined);
  if (somePusher && !allPusher) problems.push('Pusher is half configured: PUSHER_APP_ID, PUSHER_KEY and PUSHER_SECRET go together.');

  if (problems.length > 0) throw new Error(problems.join('\n'));

  return {
    port: e.PORT,
    mongoUri: e.MONGODB_URI,
    clientOrigin: e.CLIENT_ORIGIN ?? DEV_CLIENT_ORIGIN,
    firebaseProjectId: e.FIREBASE_PROJECT_ID,
    storage: allStorage
      ? {
          endpoint: e.S3_ENDPOINT,
          region: e.S3_REGION ?? 'auto',
          bucket: e.S3_BUCKET as string,
          accessKeyId: e.S3_ACCESS_KEY_ID as string,
          secretAccessKey: e.S3_SECRET_ACCESS_KEY as string,
          forcePathStyle: e.S3_FORCE_PATH_STYLE === 'true',
          publicBaseUrl: (e.CDN_BASE_URL as string).replace(/\/+$/, ''),
        }
      : undefined,
    pusher: allPusher
      ? {
          appId: e.PUSHER_APP_ID as string,
          key: e.PUSHER_KEY as string,
          secret: e.PUSHER_SECRET as string,
          cluster: e.PUSHER_CLUSTER ?? 'ap1',
          host: e.PUSHER_HOST,
          port: e.PUSHER_PORT,
          useTLS: e.PUSHER_USE_TLS !== 'false',
        }
      : undefined,
  };
}
