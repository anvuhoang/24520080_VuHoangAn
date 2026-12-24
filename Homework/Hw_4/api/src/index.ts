// Homework/Hw_4/api/src/index.ts — start-up: read the settings, connect, wire the real services, listen, shut down cleanly.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mongoose from 'mongoose';
import { createApp } from './app.ts';
import type { VerifyIdToken } from './auth.ts';
import { readConfig } from './config.ts';
import { Post } from './models.ts';
import { createPusherPublisher, noopPublisher } from './realtime.ts';
import { createCloudinaryMedia } from './cloudinary.ts';

const log = (message: string) => process.stderr.write(`${message}\n`);
const config = readConfig();

// FIREBASE_AUTH_EMULATOR_HOST makes firebase-admin accept tokens of the local Auth emulator instead of Google's.
const firebase = initializeApp(config.firebaseProjectId ? { projectId: config.firebaseProjectId } : {});
const verifyIdToken: VerifyIdToken = async (token) => {
  const decoded = await getAuth(firebase).verifyIdToken(token, true);
  return { uid: decoded.uid, name: typeof decoded['name'] === 'string' ? decoded['name'] : undefined, email: decoded.email };
};

await mongoose.connect(config.mongoUri); // Mongoose 8: no useNewUrlParser, no useUnifiedTopology, no callback

const app = createApp({
  Post,
  verifyIdToken,
  media: config.media ? createCloudinaryMedia(config.media) : undefined,
  publisher: config.pusher ? createPusherPublisher(config.pusher) : noopPublisher,
  clientOrigin: config.clientOrigin,
  log,
});

const server = app.listen(config.port, () => {
  log(`API on http://localhost:${config.port} (media ${config.media ? 'on' : 'OFF'}, realtime ${config.pusher ? 'on' : 'OFF'})`);
});

async function shutdown() {
  server.close();
  await mongoose.disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
