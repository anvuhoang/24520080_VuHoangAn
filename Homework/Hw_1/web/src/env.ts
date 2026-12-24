// Homework/Hw_1/web/src/env.ts — the VITE_* values, checked once. Everything here ships to the browser, so NOTHING secret belongs
// here: a Firebase web API key and a Pusher key are public identifiers, storage and Pusher secrets live only on the server.
import { z } from 'zod';

const text = z.string().trim().min(1).optional().catch(undefined);

const EnvSchema = z.object({
  VITE_FIREBASE_API_KEY: text,
  VITE_FIREBASE_AUTH_DOMAIN: text,
  VITE_FIREBASE_PROJECT_ID: text,
  VITE_FIREBASE_AUTH_EMULATOR_URL: text,
  VITE_PUSHER_KEY: text,
  VITE_PUSHER_CLUSTER: text,
  VITE_PUSHER_HOST: text,
  VITE_PUSHER_PORT: text,
});

export interface FirebaseSettings {
  apiKey: string;
  authDomain: string;
  projectId: string;
  emulatorUrl: string | undefined;
}

export interface PusherSettings {
  key: string;
  cluster: string;
  host: string | undefined;
  port: number | undefined;
}

export interface WebConfig {
  firebase: FirebaseSettings | null; // null: signing in is not possible, the feed is still readable
  pusher: PusherSettings | null; // null: no live updates
}

export function readWebConfig(env: Record<string, unknown>): WebConfig {
  const e = EnvSchema.parse(env);
  const firebase =
    e.VITE_FIREBASE_API_KEY && e.VITE_FIREBASE_PROJECT_ID
      ? {
          apiKey: e.VITE_FIREBASE_API_KEY,
          projectId: e.VITE_FIREBASE_PROJECT_ID,
          authDomain: e.VITE_FIREBASE_AUTH_DOMAIN ?? `${e.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
          emulatorUrl: e.VITE_FIREBASE_AUTH_EMULATOR_URL,
        }
      : null;
  const port = e.VITE_PUSHER_PORT === undefined ? undefined : Number(e.VITE_PUSHER_PORT);
  const pusher = e.VITE_PUSHER_KEY
    ? { key: e.VITE_PUSHER_KEY, cluster: e.VITE_PUSHER_CLUSTER ?? 'ap1', host: e.VITE_PUSHER_HOST, port: Number.isInteger(port) ? port : undefined }
    : null;
  return { firebase, pusher };
}
