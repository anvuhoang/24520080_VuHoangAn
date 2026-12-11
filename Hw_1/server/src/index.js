import mongoose from 'mongoose';
import { createApp } from './app.js';
import { seed } from './seed.js';

const { MONGODB_URI, VOTER_SECRET } = process.env;
const PORT = Number(process.env.PORT) || 3105;
if (!MONGODB_URI) throw new Error('MONGODB_URI is required');

const app = createApp({ voterSecret: VOTER_SECRET, trustProxy: process.env.TRUST_PROXY === 'true' });
await mongoose.connect(MONGODB_URI);
await seed();
app.listen(PORT, (error) => {
  if (error) throw error; // Express 5 reports a busy port here
  console.log(`Lab 5 Hw_1 API on http://localhost:${PORT}`);
});
