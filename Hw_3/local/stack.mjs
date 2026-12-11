// The whole app on this machine without any account: MongoDB replica set, the official Firebase Auth emulator, the
// Pusher double, a production build of the page and the real server serving it. Nothing here is a real credential.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { startFakePusher } from './fake-pusher.mjs';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const client = join(here, '..', 'client');
const server = join(here, '..', 'server');

export const PORT = 3305;
export const BASE = `http://localhost:${PORT}`;
const AUTH = '127.0.0.1:9199';
const PROJECT = 'demo-lab5-hw3'; // "demo-" projects exist only inside the emulators
const PUSHER = { port: 6003, appId: '1001', key: 'local-public-key', secret: 'local-secret-not-a-real-one' };

async function waitFor(url, child, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`A process stopped before ${url} answered.`);
    try {
      await fetch(url);
      return;
    } catch {
      if (Date.now() > deadline) throw new Error(`Nothing answered at ${url}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
}

export async function startStack({ quiet = false } = {}) {
  const stdio = quiet ? 'ignore' : 'inherit';
  const children = [];
  const run = (args, cwd, env) => {
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio });
    children.push(child);
    return child;
  };
  let mongo;
  let pusher;
  const stop = async () => {
    for (const child of children) child.kill();
    pusher?.stop();
    await mongo?.stop({ doCleanup: true, force: true });
  };

  try {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    pusher = await startFakePusher(PUSHER);

    const firebase = join(dirname(require.resolve('firebase-tools/package.json')), 'lib', 'bin', 'firebase.js');
    const emulator = run([firebase, 'emulators:start', '--only', 'auth', '--project', PROJECT], here, {});
    await waitFor(`http://${AUTH}/`, emulator);

    const viteDir = dirname(createRequire(pathToFileURL(join(client, 'package.json'))).resolve('vite/package.json'));
    const build = spawnSync(process.execPath, [join(viteDir, 'bin', 'vite.js'), 'build'], {
      cwd: client,
      stdio,
      env: {
        ...process.env,
        VITE_FIREBASE_API_KEY: 'local-public-web-key',
        VITE_FIREBASE_AUTH_DOMAIN: `${PROJECT}.firebaseapp.com`,
        VITE_FIREBASE_PROJECT_ID: PROJECT,
        VITE_FIREBASE_APP_ID: 'local-app-id',
        VITE_FIREBASE_AUTH_EMULATOR_URL: `http://${AUTH}`,
        VITE_PUSHER_KEY: PUSHER.key,
        VITE_PUSHER_HOST: '127.0.0.1',
        VITE_PUSHER_PORT: String(PUSHER.port)
      }
    });
    if (build.status !== 0) throw new Error('The web build failed.');

    const api = run(['src/index.js'], server, {
      PORT: String(PORT),
      NODE_ENV: 'development',
      MONGODB_URI: mongo.getUri('hw3-local'),
      FIREBASE_PROJECT_ID: PROJECT,
      FIREBASE_AUTH_EMULATOR_HOST: AUTH,
      PUSHER_APP_ID: PUSHER.appId,
      PUSHER_KEY: PUSHER.key,
      PUSHER_SECRET: PUSHER.secret,
      PUSHER_HOST: '127.0.0.1',
      PUSHER_PORT: String(PUSHER.port)
    });
    await waitFor(`${BASE}/healthz`, api);
    return { stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stack = await startStack();
  console.log(`\nOpen ${BASE} and choose "Sign in with Google" (the emulator offers test accounts). Ctrl+C stops.`);
  const quit = () => stack.stop().then(() => process.exit(0));
  process.once('SIGINT', quit);
  process.once('SIGTERM', quit);
}
