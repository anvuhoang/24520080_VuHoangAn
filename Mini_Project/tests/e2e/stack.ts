// tests/e2e/stack.ts — everything the app needs, on this machine: a real MongoDB REPLICA SET (change streams and transactions need
// one), the official Firebase Auth emulator, the two test doubles (Cloudinary, Pusher), the REAL API (apps/api/src/index.ts, unchanged)
// serving a production build of the web. The page and /api share one origin, so the real security headers apply.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { ADMIN, CLOUDINARY, CSP_EXTRA, PORTS, PROJECT_ID, PUSHER, WEB_ORIGIN } from './env.ts';
import { startFakeCloudinary } from './fake-cloudinary.ts';
import { startFakePusher } from './fake-pusher.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const apiDir = fileURLToPath(new URL('../../apps/api/', import.meta.url));
const webDir = fileURLToPath(new URL('../../apps/web/', import.meta.url));
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
const firebase = fileURLToPath(new URL('../../node_modules/firebase-tools/lib/bin/firebase.js', import.meta.url));
const children: ChildProcess[] = [];
// Playwright drops the stdout of the web server: every step and every child writes to stderr, so a CI log shows where a start stalls
const t0 = Date.now();
const step = (text: string) => process.stderr.write(`[stack +${Math.round((Date.now() - t0) / 1000)}s] ${text}\n`);
// any failure while starting ends the stack at once (children included), so Playwright reports it instead of waiting 240 s
process.on('unhandledRejection', (error) => {
  step(`start-up failed: ${(error as Error).message}`);
  for (const child of children) child.kill();
  process.exit(1);
});

const start = (args: string[], cwd: string, env: Record<string, string>) => {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 2, 2] });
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

step('starting the MongoDB replica set');
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, dbName: 's3t' }, instanceOpts: [{ launchTimeout: 60_000, port: PORTS.mongo }] });
await startFakeCloudinary({ port: PORTS.cloudinary, ...CLOUDINARY, allowedOrigin: WEB_ORIGIN });
await startFakePusher({ port: PORTS.pusher, ...PUSHER });

step('MongoDB ready; starting the doubles and the Auth emulator');
start([firebase, 'emulators:start', '--only', 'auth', '--project', PROJECT_ID, '--config', 'tests/e2e/firebase.json'], root, {});
await waitFor(`http://127.0.0.1:${PORTS.auth}/`);

// the administrator: an account of the emulator, whose uid the API is told about
const created = await fetch(`http://127.0.0.1:${PORTS.auth}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=e2e-public-web-key`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: ADMIN.email, password: ADMIN.password, returnSecureToken: true }),
});
const adminUid = ((await created.json()) as { localId?: string }).localId;
if (!adminUid) throw new Error('The Auth emulator did not create the administrator.');

const apiEnv = {
  PORT: String(PORTS.api),
  MONGODB_URI: mongo.getUri('s3t'),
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
  ADMIN_UIDS: adminUid,
  WEB_DIST: fileURLToPath(new URL('../../apps/web/dist', import.meta.url)),
  CSP_CONNECT_EXTRA: CSP_EXTRA.join(' '),
};

const webEnv = {
  VITE_FIREBASE_API_KEY: 'e2e-public-web-key',
  VITE_FIREBASE_PROJECT_ID: PROJECT_ID,
  VITE_FIREBASE_AUTH_EMULATOR_URL: `http://127.0.0.1:${PORTS.auth}`,
  VITE_PUSHER_KEY: PUSHER.key,
  VITE_PUSHER_HOST: '127.0.0.1',
  VITE_PUSHER_PORT: String(PORTS.pusher),
};
step('Auth emulator ready; building the web');
const build = spawnSync(process.execPath, [vite, 'build'], { cwd: webDir, env: { ...process.env, ...webEnv }, stdio: ['ignore', 2, 2], timeout: 180_000 });
if (build.status !== 0) throw new Error('The web build failed.');

// the demo data (4 matches, a dossier) the way a real deployment loads it: with the seed command
step('web built; seeding');
const seeded = spawnSync(process.execPath, ['src/seed-cli.ts'], { cwd: apiDir, env: { ...process.env, ...apiEnv }, stdio: ['ignore', 2, 2], timeout: 60_000 });
if (seeded.status !== 0) throw new Error(`Seeding failed (status ${seeded.status}, signal ${seeded.signal}).`);
step('seeded; starting the API');

start(['src/index.ts'], apiDir, apiEnv);
await waitFor(`http://127.0.0.1:${PORTS.api}/api/health`);
step('API answers: the stack is ready');

async function stop() {
  for (const child of children) child.kill();
  await mongo.stop();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
