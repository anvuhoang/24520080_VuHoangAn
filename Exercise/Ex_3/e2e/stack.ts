// Exercise/Ex_3/e2e/stack.ts — everything the app needs, on this machine: a real MongoDB, the official Firebase Auth emulator,
// the two test doubles (storage, Pusher), the REAL API (Ex_1/src/index.ts, unchanged) and a production build of the web.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PORTS, PROJECT_ID, PUSHER, STORAGE, WEB_ORIGIN } from './env.ts';
import { startFakePusher } from './fake-pusher.ts';
import { startFakeStorage } from './fake-storage.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const webDir = fileURLToPath(new URL('../../Ex_0/', import.meta.url));
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
const firebase = fileURLToPath(new URL('../../node_modules/firebase-tools/lib/bin/firebase.js', import.meta.url));
const children: ChildProcess[] = [];

const start = (args: string[], cwd: string, env: Record<string, string>) => {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'inherit', 'inherit'] });
  children.push(child);
  return child;
};

async function waitFor(url: string, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      await fetch(url);
      return;
    } catch {
      if (Date.now() > deadline) throw new Error(`Nothing answered at ${url}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
}

const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000, port: PORTS.mongo } });
await startFakeStorage({ port: PORTS.storage, ...STORAGE, allowedOrigin: WEB_ORIGIN });
await startFakePusher({ port: PORTS.pusher, ...PUSHER });

start([firebase, 'emulators:start', '--only', 'auth', '--project', PROJECT_ID, '--config', 'Ex_3/e2e/firebase.json'], root, {});
await waitFor(`http://127.0.0.1:${PORTS.auth}/`);

const publicBase = `http://127.0.0.1:${PORTS.storage}/${STORAGE.bucket}`;
start(['src/index.ts'], fileURLToPath(new URL('../../Ex_1/', import.meta.url)), {
  PORT: String(PORTS.api),
  MONGODB_URI: `${mongo.getUri()}evidence`,
  CLIENT_ORIGIN: WEB_ORIGIN,
  FIREBASE_PROJECT_ID: PROJECT_ID,
  FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${PORTS.auth}`,
  S3_ENDPOINT: `http://127.0.0.1:${PORTS.storage}`,
  S3_BUCKET: STORAGE.bucket,
  S3_ACCESS_KEY_ID: STORAGE.accessKeyId,
  S3_SECRET_ACCESS_KEY: STORAGE.secretAccessKey,
  S3_FORCE_PATH_STYLE: 'true',
  CDN_BASE_URL: publicBase,
  PUSHER_APP_ID: PUSHER.appId,
  PUSHER_KEY: PUSHER.key,
  PUSHER_SECRET: PUSHER.secret,
  PUSHER_HOST: '127.0.0.1',
  PUSHER_PORT: String(PORTS.pusher),
  PUSHER_USE_TLS: 'false',
});

const webEnv = {
  VITE_FIREBASE_API_KEY: 'e2e-public-web-key',
  VITE_FIREBASE_PROJECT_ID: PROJECT_ID,
  VITE_FIREBASE_AUTH_EMULATOR_URL: `http://127.0.0.1:${PORTS.auth}`,
  VITE_PUSHER_KEY: PUSHER.key,
  VITE_PUSHER_HOST: '127.0.0.1',
  VITE_PUSHER_PORT: String(PORTS.pusher),
  API_URL: `http://127.0.0.1:${PORTS.api}`,
};
const build = spawnSync(process.execPath, [vite, 'build'], { cwd: webDir, env: { ...process.env, ...webEnv }, stdio: 'inherit' });
if (build.status !== 0) throw new Error('The web build failed.');
await waitFor(`http://127.0.0.1:${PORTS.api}/api/v2/posts`);
start([vite, 'preview', '--host', '127.0.0.1', '--port', String(PORTS.web), '--strictPort'], webDir, webEnv);

async function stop() {
  for (const child of children) child.kill();
  await mongo.stop();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
