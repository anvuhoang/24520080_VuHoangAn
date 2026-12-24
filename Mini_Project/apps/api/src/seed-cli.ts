// apps/api/src/seed-cli.ts — `npm run seed -w @s3t/api`: load the demo matches and dossier once (nothing is added if data exists).
import mongoose from 'mongoose';
import { readConfig } from './config.ts';
import { models } from './models.ts';
import { seed } from './seed.ts';

const config = readConfig();
await mongoose.connect(config.mongoUri);
process.stdout.write(`${JSON.stringify(await seed(models))}\n`);
await mongoose.disconnect();
