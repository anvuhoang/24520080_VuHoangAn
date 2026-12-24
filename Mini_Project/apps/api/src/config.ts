// apps/api/src/config.ts — every setting comes from the environment, is checked once at start-up, and never has a secret default.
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
  // Firebase uids (comma separated) that may record a match result and publish a dossier. Nobody is an admin by default.
  ADMIN_UIDS: optional,
  // folder with the built web app: when set, this one service serves the site and the API
  WEB_DIST: optional,
  // extra origins the page may connect to (the local test doubles); empty in production
  CSP_CONNECT_EXTRA: optional,
  // Cloudinary: either the one-line CLOUDINARY_URL (cloudinary://<api key>:<api secret>@<cloud name>) or the three parts
  CLOUDINARY_URL: optional,
  CLOUDINARY_CLOUD_NAME: optional,
  CLOUDINARY_API_KEY: optional,
  CLOUDINARY_API_SECRET: optional,
  // only for the tests: a local double of Cloudinary instead of https://api.cloudinary.com
  CLOUDINARY_API_BASE: optional,
  // Pusher Channels (server side: these are secrets)
  PUSHER_APP_ID: optional,
  PUSHER_KEY: optional,
  PUSHER_SECRET: optional,
  PUSHER_CLUSTER: optional,
  PUSHER_HOST: optional,
  PUSHER_PORT: optional,
  PUSHER_USE_TLS: optional,
});

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  apiBase: string;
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
  adminUids: string[];
  webDist: string | undefined;
  cspConnectExtra: string[];
  production: boolean;
  media: CloudinaryConfig | undefined;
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
  if (production && e.CSP_CONNECT_EXTRA) problems.push('CSP_CONNECT_EXTRA is for local tests only: it must be empty in production.');
  if (production && !e.FIREBASE_PROJECT_ID) problems.push('FIREBASE_PROJECT_ID is missing: without it no ID token can be verified.');

  const media = readCloudinary(e, production, problems);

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
    adminUids: (e.ADMIN_UIDS ?? '').split(',').map((uid) => uid.trim()).filter(Boolean),
    webDist: e.WEB_DIST,
    cspConnectExtra: (e.CSP_CONNECT_EXTRA ?? '').split(/\s+/).filter(Boolean),
    production,
    media,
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

type Env = z.infer<typeof EnvSchema>;

// CLOUDINARY_URL wins when it is set. A half-configured service is an error, not "off": two of the three parts is a typo.
function readCloudinary(e: Env, production: boolean, problems: string[]): CloudinaryConfig | undefined {
  const apiBase = e.CLOUDINARY_API_BASE ?? 'https://api.cloudinary.com';
  if (production && !apiBase.startsWith('https://')) problems.push('CLOUDINARY_API_BASE must use https in production.');
  if (e.CLOUDINARY_URL) {
    const match = /^cloudinary:\/\/([^:@/\s]+):([^:@/\s]+)@([^:@/\s]+)$/.exec(e.CLOUDINARY_URL);
    if (!match) {
      // never print the value: it holds the secret
      problems.push('CLOUDINARY_URL must look like cloudinary://<api key>:<api secret>@<cloud name>.');
      return undefined;
    }
    return { apiKey: match[1] as string, apiSecret: match[2] as string, cloudName: match[3] as string, apiBase };
  }
  const parts = [e.CLOUDINARY_CLOUD_NAME, e.CLOUDINARY_API_KEY, e.CLOUDINARY_API_SECRET];
  if (parts.every((value) => value === undefined)) return undefined;
  if (parts.some((value) => value === undefined)) {
    problems.push('Cloudinary is half configured: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET go together.');
    return undefined;
  }
  return { cloudName: parts[0] as string, apiKey: parts[1] as string, apiSecret: parts[2] as string, apiBase };
}
