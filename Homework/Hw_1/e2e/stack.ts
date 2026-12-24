// Homework/Hw_1/e2e/stack.ts — everything the app needs, on this machine: a real MongoDB, the official Firebase Auth emulator,
// the two test doubles (Cloudinary, Pusher), the REAL API (api/src/index.ts, unchanged) and a production build of the web.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { CLOUDINARY, PORTS, PROJECT_ID, PUSHER, WEB_ORIGIN } from './env.ts';
import { startFakePusher } from './fake-pusher.ts';
import { startFakeCloudinary } from './fake-cloudinary.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const webDir = fileURLToPath(new URL('../web/', import.meta.url));
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const firebase = fileURLToPath(new URL('../node_modules/firebase-tools/lib/bin/firebase.js', import.meta.url));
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
await startFakeCloudinary({ port: PORTS.cloudinary, ...CLOUDINARY, allowedOrigin: WEB_ORIGIN });
await startFakePusher({ port: PORTS.pusher, ...PUSHER });

start([firebase, 'emulators:start', '--only', 'auth', '--project', PROJECT_ID, '--config', 'e2e/firebase.json'], root, {});
await waitFor(`http://127.0.0.1:${PORTS.auth}/`);

start(['src/index.ts'], fileURLToPath(new URL('../api/', import.meta.url)), {
  PORT: String(PORTS.api),
  MONGODB_URI: `${mongo.getUri()}evidence`,
  CLIENT_ORIGIN: WEB_ORIGIN,
  FIREBASE_PROJECT_ID: PROJECT_ID,
  FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${PORTS.auth}`,
  CLOUDINARY_CLOUD_NAME: CLOUDINARY.cloudName,
  CLOUDINARY_API_KEY: CLOUDINARY.apiKey,
  CLOUDINARY_API_SECRET: CLOUDINARY.apiSecret,
  CLOUDINARY_API_BASE: `http://127.0.0.1:${PORTS.cloudinary}`,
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
