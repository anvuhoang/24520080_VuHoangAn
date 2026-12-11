import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mongoose from 'mongoose';
import Pusher from 'pusher';
import { createApp } from './app.js';
import { watchMessages } from './changeStream.js';
import { readConfig } from './config.js';
import { Message } from './models/Message.js';
import { channelName } from './rooms.js';

const config = readConfig();
await mongoose.connect(config.mongoUri);
await Message.init(); // the unique index must exist before the first message

const auth = getAuth(initializeApp({ projectId: config.firebaseProjectId }));
const pusher = new Pusher(config.pusher);

const watcher = watchMessages({
  Model: Message,
  publish: async (message) => {
    const response = await pusher.trigger(channelName(message.roomId), 'chat-message', message);
    if (!response.ok) throw new Error(`Pusher answered ${response.status}`);
  },
  onError: (error) => console.error('change stream:', error.message)
});

const server = createApp({
  verifyIdToken: (token) => auth.verifyIdToken(token),
  authorizeChannel: (socketId, channel) => pusher.authorizeChannel(socketId, channel),
  webDir: fileURLToPath(new URL('../../client/dist', import.meta.url)),
  trustProxy: config.trustProxy
}).listen(config.port, (error) => {
  if (error) throw error; // Express 5 reports a busy port here
  console.log(`Chat server on http://localhost:${config.port}`);
});

async function shutdown() {
  server.close();
  await watcher.stop();
  await mongoose.disconnect();
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
