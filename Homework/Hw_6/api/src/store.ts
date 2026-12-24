// Homework/Hw_6/api/src/store.ts — the state of the league, in memory. A restart goes back to the seed (see the README).
import { CLUB, applyResult, type Match, type MatchInput, type Reaction, type ReactionInput, type StandingRow } from '@hw6/contracts/football';
import type { State } from '@hw6/contracts/api';

const row = (team: string, played: number, points: number, goalsFor: number, goalsAgainst: number): StandingRow => ({ team, played, points, goalsFor, goalsAgainst });

// the table before the matches below (fictional teams)
const BASELINE: StandingRow[] = [
  row('Riverside', 20, 44, 40, 20),
  row('Harbor Town', 20, 38, 35, 24),
  row('Northgate', 20, 31, 28, 25),
  row('Westfield', 20, 27, 24, 26),
  row(CLUB, 20, 22, 21, 27),
  row('Eastbridge', 20, 19, 20, 30),
  row('Kingsmere', 20, 18, 18, 31),
  row('Lowmoor', 20, 12, 15, 38),
];

const SEED: MatchInput[] = [
  { date: '2026-03-01', opponent: 'Lowmoor', home: true, goalsFor: 2, goalsAgainst: 0 },
  { date: '2026-03-08', opponent: 'Riverside', home: false, goalsFor: 1, goalsAgainst: 1 },
  { date: '2026-03-15', opponent: 'Kingsmere', home: true, goalsFor: 0, goalsAgainst: 1 },
  { date: '2026-03-22', opponent: 'Harbor Town', home: false, goalsFor: 0, goalsAgainst: 2 },
];

export interface Store {
  state(): State;
  addMatch(input: MatchInput): Match;
  addReaction(input: ReactionInput): Reaction | null;
  subscribe(listener: (state: State) => void): () => void;
}

export function createStore(now: () => Date = () => new Date()): Store {
  let standings = BASELINE;
  const matches: Match[] = [];
  const reactions: Reaction[] = [];
  const listeners = new Set<(state: State) => void>();

  const snapshot = (): State => ({ matches: structuredClone(matches), standings: structuredClone(standings), reactions: structuredClone(reactions) });
  const notify = () => {
    const state = snapshot();
    for (const listener of listeners) listener(state);
  };
  const add = (input: MatchInput) => {
    standings = applyResult(standings, input); // throws before anything is stored when the opponent is unknown
    const match: Match = { ...input, id: matches.length + 1 };
    matches.push(match);
    return match;
  };
  for (const input of SEED) add(input);

  return {
    state: snapshot,
    addMatch(input) {
      const match = add(input);
      notify();
      return match;
    },
    addReaction(input) {
      if (!matches.some((match) => match.id === input.matchId)) return null;
      const reaction: Reaction = { ...input, id: reactions.length + 1, createdAt: now().toISOString() };
      reactions.push(reaction);
      notify();
      return reaction;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
