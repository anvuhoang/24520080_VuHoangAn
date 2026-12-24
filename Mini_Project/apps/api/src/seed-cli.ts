// apps/api/src/seed-cli.ts — `npm run seed -w @s3t/api`: load the demo matches and dossier once (nothing is added if data exists).
import mongoose from 'mongoose';
import { readConfig } from './config.ts';
import { models } from './models.ts';
import { seed } from './seed.ts';

const config = readConfig();
await mongoose.connect(config.mongoUri);
process.stdout.write(`${JSON.stringify(await seed(models))}\n`);
// The data is written. disconnect() can wait on a replica-set monitor for a long time (seen in CI), so it gets 5 s,
// then the command ends either way: a one-shot command must not keep a deploy or a test stack waiting.
await Promise.race([mongoose.disconnect(), new Promise((resolve) => setTimeout(resolve, 5_000).unref())]);
process.exit(0);
