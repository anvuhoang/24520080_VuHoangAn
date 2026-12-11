// `npm run dev`: the API on a throw-away single-node replica set, so the demo needs no database and no secrets.
// The data is gone when the process stops.
import { randomBytes } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1 },
  instanceOpts: [{ launchTimeout: 60_000 }]
});
process.env.MONGODB_URI = replSet.getUri('lab5_hw1');
process.env.VOTER_SECRET ??= randomBytes(32).toString('hex');

// stopping removes the temporary database folder; without this it stays in the temp directory
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    const { default: mongoose } = await import('mongoose');
    await mongoose.disconnect();
    await replSet.stop();
    process.exit(0);
  });
}

await import('../src/index.js');
