// apps/api/src/index.ts — start-up: read the settings, connect, wire the real services, listen, shut down cleanly.
import { resolve } from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mongoose from 'mongoose';
import { createApp } from './app.ts';
import type { VerifyIdToken } from './auth.ts';
import { watchChanges } from './changeStreams.ts';
import { createCloudinaryMedia } from './cloudinary.ts';
import { readConfig } from './config.ts';
import { ALL_MODELS, models } from './models.ts';
import { createPusherPublisher, noopPublisher } from './realtime.ts';

const log = (message: string) => process.stderr.write(`${message}\n`);
const config = readConfig();

// FIREBASE_AUTH_EMULATOR_HOST makes firebase-admin accept tokens of the local Auth emulator instead of Google's.
const firebase = initializeApp(config.firebaseProjectId ? { projectId: config.firebaseProjectId } : {});
const verifyIdToken: VerifyIdToken = async (token) => {
  const decoded = await getAuth(firebase).verifyIdToken(token, true);
  return { uid: decoded.uid, name: typeof decoded['name'] === 'string' ? decoded['name'] : undefined, email: decoded.email };
};

await mongoose.connect(config.mongoUri); // Mongoose 8: no useNewUrlParser, no useUnifiedTopology, no callback
// the unique and compound indexes are part of the contract: build them before taking traffic
await Promise.all(ALL_MODELS.map((model) => model.init()));

const watcher = watchChanges(models, config.pusher ? createPusherPublisher(config.pusher) : noopPublisher, log);
await watcher.ready.catch((error: unknown) => log(`[realtime] change streams are not available (${(error as Error).name}): MongoDB must be a replica set (Atlas is).`));

const app = createApp({
  models,
  verifyIdToken,
  media: config.media ? createCloudinaryMedia(config.media) : undefined,
  adminUids: config.adminUids,
  clientOrigin: config.clientOrigin,
  webDist: config.webDist ? resolve(config.webDist) : undefined,
  production: config.production,
  cspConnectExtra: config.cspConnectExtra,
  log,
});

const server = app.listen(config.port, () => {
  log(`API on http://localhost:${config.port} (media ${config.media ? 'on' : 'OFF'}, realtime ${config.pusher ? 'on' : 'OFF'}, site ${config.webDist ? 'served' : 'not served'})`);
});

async function shutdown() {
  server.close();
  await watcher.close();
  await mongoose.disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
