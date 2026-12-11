import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { SEED_REELS } from './data/reels.js';
import { AppealSignature } from './models/AppealSignature.js';
import { EvidenceReel } from './models/EvidenceReel.js';

// Adds the sample reels to an EMPTY collection only: running it again never touches existing data.
export async function seed() {
  await Promise.all([EvidenceReel.init(), AppealSignature.init()]); // the unique index must exist before any vote
  if ((await EvidenceReel.estimatedDocumentCount()) > 0) return 0;
  const created = await EvidenceReel.insertMany(SEED_REELS);
  return created.length;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Seeded ${await seed()} reels`);
  await mongoose.disconnect();
}
