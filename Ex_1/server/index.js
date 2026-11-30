// server/index.js
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { Message } from './models/Message.js';
import { watchMessages } from './changeStream.js';

const PORT = Number(process.env.PORT) || 3005;
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error('MONGODB_URI is required in environment');
}

await mongoose.connect(MONGODB_URI);

const app = createApp({
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173'
});

watchMessages(Message, null, () => {});

app.listen(PORT, () => {
  console.log(`Lab 5 Ex_1 server listening on port ${PORT}`);
});
