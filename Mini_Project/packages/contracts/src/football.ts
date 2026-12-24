// packages/contracts/src/football.ts — the rules of the tracker, as pure functions. The API and the web app both call them,
// so the number on the screen and the number the tests check come from the same code.
import { z } from 'zod';

export const CLUB = 'Man Dan FC';

export const MatchInputSchema = z.strictObject({
  date: z.iso.date(),
  opponent: z.string().trim().min(1).max(40),
  home: z.boolean(),
  goalsFor: z.number().int().min(0).max(30),
  goalsAgainst: z.number().int().min(0).max(30),
});
export type MatchInput = z.infer<typeof MatchInputSchema>;

export const OBJECT_ID = /^[0-9a-f]{24}$/;
// ids are Mongo ObjectIds (hex strings): within one server process they sort in the order they were created
export const MatchSchema = MatchInputSchema.extend({ id: z.string().regex(OBJECT_ID) });
export type Match = z.infer<typeof MatchSchema>;

export const StandingRowSchema = z.strictObject({
  team: z.string(),
  played: z.number().int().min(0),
  points: z.number().int().min(0),
  goalsFor: z.number().int().min(0),
  goalsAgainst: z.number().int().min(0),
});
export type StandingRow = z.infer<typeof StandingRowSchema>;

export type Result = 'W' | 'D' | 'L';

export const resultOf = (match: Pick<Match, 'goalsFor' | 'goalsAgainst'>): Result =>
  match.goalsFor > match.goalsAgainst ? 'W' : match.goalsFor < match.goalsAgainst ? 'L' : 'D';

// Newest first. Two matches on one day are told apart by id (the later one was entered later).
export const newestFirst = (matches: readonly Match[]): Match[] => [...matches].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

// The consecutive defeats that end at the most recent match. A win or a draw ends the streak; no matches is 0.
export function losingStreak(matches: readonly Match[]): number {
  let streak = 0;
  for (const match of newestFirst(matches)) {
    if (resultOf(match) !== 'L') break;
    streak += 1;
  }
  return streak;
}

// The longest run of defeats anywhere in the history, for the "worst ever" line.
export function longestLosingStreak(matches: readonly Match[]): number {
  let best = 0;
  let run = 0;
  for (const match of [...newestFirst(matches)].reverse()) {
    run = resultOf(match) === 'L' ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export const POINTS = { W: 3, D: 1, L: 0 } as const;

// League order: points, then goal difference, then goals scored, then name (so the order never depends on input order).
export const rankTable = (table: readonly StandingRow[]): StandingRow[] =>
  [...table].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) ||
      b.goalsFor - a.goalsFor ||
      a.team.localeCompare(b.team)
  );

// A result changes two rows: ours and the opponent's. A table without the opponent is refused, not guessed.
export function applyResult(table: readonly StandingRow[], match: Pick<Match, 'opponent' | 'goalsFor' | 'goalsAgainst'>): StandingRow[] {
  if (!table.some((row) => row.team === CLUB) || !table.some((row) => row.team === match.opponent)) {
    throw new RangeError('Both teams must be in the table.');
  }
  if (match.opponent === CLUB) throw new RangeError('A team cannot play itself.');
  const mine = resultOf(match);
  const theirs: Result = mine === 'W' ? 'L' : mine === 'L' ? 'W' : 'D';
  return table.map((row) => {
    if (row.team === CLUB) return { ...row, played: row.played + 1, points: row.points + POINTS[mine], goalsFor: row.goalsFor + match.goalsFor, goalsAgainst: row.goalsAgainst + match.goalsAgainst };
    if (row.team === match.opponent) return { ...row, played: row.played + 1, points: row.points + POINTS[theirs], goalsFor: row.goalsFor + match.goalsAgainst, goalsAgainst: row.goalsAgainst + match.goalsFor };
    return row;
  });
}

// The league table is DERIVED: a baseline (the table before the matches below) plus every recorded match. The API and the browser
// both call this, so a live "match inserted" event only has to carry the match.
export function buildStandings(baseline: readonly StandingRow[], matches: readonly Match[]): StandingRow[] {
  const chronological = [...newestFirst(matches)].reverse();
  return chronological.reduce<StandingRow[]>((table, match) => applyResult(table, match), [...baseline]);
}

export interface RelegationGap {
  // the team that is second from the bottom of the ranked table
  rival: string;
  // our points minus theirs: positive means we are above them
  delta: number;
  // our rank, 1 = top
  position: number;
  // true when we are that team ourselves (delta is then 0)
  isRival: boolean;
}

// "Second from bottom": the line the club is watching. Fewer than three teams has no such line, so the answer is null.
export function relegationGap(table: readonly StandingRow[]): RelegationGap | null {
  const ranked = rankTable(table);
  const us = ranked.findIndex((row) => row.team === CLUB);
  const ours = ranked[us];
  const rival = ranked[ranked.length - 2];
  if (!ours || !rival || ranked.length < 3) return null;
  return { rival: rival.team, delta: ours.points - rival.points, position: us + 1, isRival: rival.team === CLUB };
}

export const REACTIONS = ['😡', '😢', '😤', '🙏', '😂'] as const;
export const ReactionInputSchema = z.strictObject({
  matchId: z.string().regex(OBJECT_ID),
  // made by the browser for each submit: a double click or a retry cannot post the same reaction twice
  clientRequestId: z.uuid(),
  author: z.string().trim().min(1, 'Enter your name.').max(30, 'At most 30 characters.'),
  text: z.string().trim().min(1, 'Write something.').max(140, 'At most 140 characters.'),
  emoji: z.enum(REACTIONS),
});
export type ReactionInput = z.infer<typeof ReactionInputSchema>;
export const ReactionSchema = ReactionInputSchema.omit({ clientRequestId: true }).extend({ id: z.string().regex(OBJECT_ID), createdAt: z.iso.datetime() });
export type Reaction = z.infer<typeof ReactionSchema>;
