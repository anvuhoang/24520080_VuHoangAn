// apps/api/src/seed.ts — the table before the recorded matches, and demo content (fictional) that `npm run seed` can load.
import type { StandingRow } from '@s3t/contracts/football';
import { CLUB } from '@s3t/contracts/football';
import type { Models } from './models.ts';

const row = (team: string, played: number, points: number, goalsFor: number, goalsAgainst: number): StandingRow => ({ team, played, points, goalsFor, goalsAgainst });

// The league table before the first recorded match (fictional teams). Every recorded match is added on top of it, in the API and in the browser.
export const BASELINE: readonly StandingRow[] = [
  row('Riverside', 20, 44, 40, 20),
  row('Harbor Town', 20, 38, 35, 24),
  row('Northgate', 20, 31, 28, 25),
  row('Westfield', 20, 27, 24, 26),
  row(CLUB, 20, 22, 21, 27),
  row('Eastbridge', 20, 19, 20, 30),
  row('Kingsmere', 20, 18, 18, 31),
  row('Lowmoor', 20, 12, 15, 38),
];

export const SEED_MATCHES = [
  { date: '2026-03-01', opponent: 'Lowmoor', home: true, goalsFor: 2, goalsAgainst: 0 },
  { date: '2026-03-08', opponent: 'Riverside', home: false, goalsFor: 1, goalsAgainst: 1 },
  { date: '2026-03-15', opponent: 'Kingsmere', home: true, goalsFor: 0, goalsAgainst: 1 },
  { date: '2026-03-22', opponent: 'Harbor Town', home: false, goalsFor: 0, goalsAgainst: 2 },
];

export const SEED_DOSSIERS = [
  {
    title: 'Sample dossier: match-day incident review',
    summary: 'A demonstration dossier (fictional). Each claim lists where its proof can be checked; the petition asks the league to publish its review.',
    evidence: [{ claim: 'The review was requested in writing.', source: 'https://example.com/requests/1' }],
  },
];

// Idempotent: nothing is added when the collection already has documents.
export async function seed(models: Models): Promise<{ matches: number; dossiers: number }> {
  let matches = 0;
  let dossiers = 0;
  if ((await models.Match.estimatedDocumentCount()) === 0) matches = (await models.Match.insertMany(SEED_MATCHES)).length;
  if ((await models.Dossier.estimatedDocumentCount()) === 0) dossiers = (await models.Dossier.insertMany(SEED_DOSSIERS)).length;
  return { matches, dossiers };
}
