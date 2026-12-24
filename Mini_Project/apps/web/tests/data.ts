// apps/web/tests/data.ts — builders for the records of the hub, and a tiny API in memory for the pages other than the feed.
import { vi } from 'vitest';
import type { Dossier } from '@s3t/contracts/dossier';
import type { Match, Reaction, StandingRow } from '@s3t/contracts/football';
import type { Reel } from '@s3t/contracts/reel';
import type { TrackerState } from '@s3t/contracts/tracker';
import { json } from './fakes.ts';

export const oid = (n: number) => n.toString(16).padStart(24, '0');

export const dossier = (n: number, extra: Partial<Dossier> = {}): Dossier => ({
  _id: oid(n),
  title: `Dossier ${n}`,
  summary: `Summary ${n}`,
  evidence: [{ claim: `Claim ${n}`, source: `https://source.test/${n}` }],
  signatures: n * 10,
  createdAt: new Date(Date.UTC(2026, 11, 1, 10, n)).toISOString(),
  ...extra,
});

export const reel = (n: number, extra: Partial<Reel> = {}): Reel => ({
  _id: oid(n),
  authorUid: `uid-${n}`,
  username: `Player ${n}`,
  caption: `Reel ${n}`,
  videoUrl: `https://cdn.test/reels/uid-${n}/${n}.mp4`,
  createdAt: new Date(Date.UTC(2026, 11, 2, 10, n)).toISOString(),
  ...extra,
});

export const match = (n: number, goalsFor: number, goalsAgainst: number, opponent = 'Rivals FC'): Match => ({
  id: oid(n),
  date: `2026-11-${String(n).padStart(2, '0')}`,
  opponent,
  home: true,
  goalsFor,
  goalsAgainst,
});

export const reaction = (n: number, matchId: string, extra: Partial<Reaction> = {}): Reaction => ({
  id: oid(n),
  matchId,
  author: `Fan ${n}`,
  text: `Reaction ${n}`,
  emoji: '😡',
  createdAt: '2026-11-20T10:00:00.000Z',
  ...extra,
});

export const BASELINE: StandingRow[] = [
  { team: 'Alpha FC', played: 10, points: 25, goalsFor: 20, goalsAgainst: 8 },
  { team: 'Man Dan FC', played: 10, points: 9, goalsFor: 8, goalsAgainst: 15 },
  { team: 'Rivals FC', played: 10, points: 8, goalsFor: 9, goalsAgainst: 14 },
  { team: 'Basement FC', played: 10, points: 4, goalsFor: 5, goalsAgainst: 20 },
];

export const trackerState = (matches: Match[] = [], reactions: Reaction[] = []): TrackerState => ({ baseline: BASELINE, matches, reactions });

// GET answers for the new pages, and the petition POST. `override` answers one call differently.
export function fakeHubApi(data: { dossiers?: Dossier[]; reels?: Reel[]; tracker?: TrackerState } = {}) {
  const state = {
    dossiers: [...(data.dossiers ?? [])],
    reels: [...(data.reels ?? [])],
    tracker: data.tracker ?? trackerState(),
    signed: new Set<string>(),
    nextSign: 1,
    calls: [] as { method: string; url: string; body: unknown; headers: Record<string, string> }[],
    override: null as null | ((url: string, method: string) => Response | null),
  };
  const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    state.calls.push({ method, url: input, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined, headers: (init.headers ?? {}) as Record<string, string> });
    const forced = state.override?.(input, method);
    if (forced) return forced;
    if (input === '/api/v2/posts') return json([]);
    if (input === '/api/v2/reels' && method === 'GET') return json(state.reels);
    if (input === '/api/v2/dossiers') return json(state.dossiers);
    if (input === '/api/v2/tracker') return json(state.tracker);
    const one = /^\/api\/v2\/dossiers\/([0-9a-f]{24})(\/sign)?$/.exec(input);
    if (one) {
      const found = state.dossiers.find((d) => d._id === one[1]);
      if (!found) return json({ error: 'There is no such dossier.' }, 404);
      if (!one[2]) return json(found);
      const already = state.signed.has(found._id);
      state.signed.add(found._id);
      if (!already) found.signatures += 1;
      return json({ signatures: found.signatures, alreadySigned: already });
    }
    if (input === '/api/v2/media/sign') {
      return json({ uploadUrl: 'https://api.cloudinary.test/v1_1/demo/video/upload', cloudName: 'demo', apiKey: '1234', timestamp: 1_765_447_200, signature: 'a'.repeat(40), publicId: `reels/alice/${state.nextSign++}`, allowedFormats: 'mp4,webm,mov', resourceType: 'video', ttl: 3600 });
    }
    if (input === '/api/v2/reels' && method === 'POST') {
      const body = JSON.parse(String(init.body)) as { caption: string; publicId: string; telemetry?: Reel['telemetry'] };
      return json(reel(800, { authorUid: 'alice', username: 'Alice', caption: body.caption, videoUrl: `https://res.cloudinary.test/demo/video/upload/${body.publicId}.mp4`, ...(body.telemetry ? { telemetry: body.telemetry } : {}) }), 201);
    }
    if (input === '/api/v2/tracker/reactions' && method === 'POST') {
      const body = JSON.parse(String(init.body)) as { matchId: string; author: string; text: string; emoji: Reaction['emoji'] };
      return json(reaction(900, body.matchId, { author: body.author, text: body.text, emoji: body.emoji }), 201);
    }
    return json({ error: 'Not found.' }, 404);
  });
  return { state, fetchMock, posts: () => state.calls.filter((c) => c.method === 'POST') };
}
