// packages/contracts/tests/football.test.ts — streak and standings edge cases (the "regression" tests of the brief).
import { describe, expect, it } from 'vitest';
import { CLUB, applyResult, buildStandings, longestLosingStreak, losingStreak, rankTable, relegationGap, resultOf, ReactionInputSchema, MatchInputSchema, type Match, type StandingRow } from '../src/football.ts';

let id = 0;
const oid = (n: number) => n.toString(16).padStart(24, '0');
const m = (date: string, goalsFor: number, goalsAgainst: number, opponent = 'Rovers'): Match => ({ id: oid(++id), date, opponent, home: true, goalsFor, goalsAgainst });
const row = (team: string, points: number, goalsFor = 0, goalsAgainst = 0): StandingRow => ({ team, played: 0, points, goalsFor, goalsAgainst });

describe('resultOf', () => {
  it('reads the score from our side', () => {
    expect([resultOf({ goalsFor: 2, goalsAgainst: 1 }), resultOf({ goalsFor: 1, goalsAgainst: 1 }), resultOf({ goalsFor: 0, goalsAgainst: 3 })]).toEqual(['W', 'D', 'L']);
  });
});

describe('losingStreak', () => {
  it('is 0 with no matches', () => expect(losingStreak([])).toBe(0));
  it('counts the defeats that end at the latest match', () => {
    expect(losingStreak([m('2026-01-01', 2, 0), m('2026-01-08', 0, 1), m('2026-01-15', 0, 2), m('2026-01-22', 1, 3)])).toBe(3);
  });
  it('is 0 when the latest match is a win or a draw', () => {
    expect(losingStreak([m('2026-01-01', 0, 1), m('2026-01-08', 1, 0)])).toBe(0);
    expect(losingStreak([m('2026-01-01', 0, 1), m('2026-01-08', 1, 1)])).toBe(0);
  });
  it('a draw ends a streak: it does not count and does not continue it', () => {
    expect(losingStreak([m('2026-01-01', 0, 1), m('2026-01-08', 1, 1), m('2026-01-15', 0, 1)])).toBe(1);
  });
  it('does not depend on the order the matches arrive in', () => {
    const matches = [m('2026-02-01', 0, 1), m('2026-01-01', 3, 0), m('2026-03-01', 0, 2), m('2026-02-15', 0, 4)];
    expect(losingStreak(matches)).toBe(3);
    expect(losingStreak([...matches].reverse())).toBe(3);
  });
  it('tells two matches of one day apart by id', () => {
    const a = m('2026-04-01', 2, 0);
    const b = m('2026-04-01', 0, 2);
    expect(losingStreak([a, b])).toBe(1); // b is later
    expect(losingStreak([b, a])).toBe(1);
  });
  it('a 0-0 draw is not a defeat; a one-goal defeat is', () => {
    expect(losingStreak([m('2026-01-01', 0, 0)])).toBe(0);
    expect(losingStreak([m('2026-01-01', 4, 5)])).toBe(1);
  });
  it('a long unbroken run counts every match', () => {
    const run = Array.from({ length: 12 }, (_, i) => m(`2026-05-${String(i + 1).padStart(2, '0')}`, 0, 1));
    expect(losingStreak(run)).toBe(12);
  });
  it('does not change its input', () => {
    const matches = [m('2026-06-02', 0, 1), m('2026-06-01', 0, 1)];
    const copy = structuredClone(matches);
    losingStreak(matches);
    expect(matches).toEqual(copy);
  });
});

describe('longestLosingStreak', () => {
  it('finds the worst run anywhere, not only the current one', () => {
    const matches = [m('2026-01-01', 0, 1), m('2026-01-02', 0, 1), m('2026-01-03', 0, 1), m('2026-01-04', 1, 0), m('2026-01-05', 0, 1)];
    expect(longestLosingStreak(matches)).toBe(3);
    expect(losingStreak(matches)).toBe(1);
  });
  it('is 0 with no matches or no defeat', () => {
    expect(longestLosingStreak([])).toBe(0);
    expect(longestLosingStreak([m('2026-01-01', 1, 0)])).toBe(0);
  });
});

describe('applyResult', () => {
  const table = [row(CLUB, 10), row('Rovers', 10), row('United', 5)];
  it('gives 3 and 0, 1 and 1, 0 and 3, goals mirrored for the opponent', () => {
    const win = applyResult(table, { opponent: 'Rovers', goalsFor: 2, goalsAgainst: 0 });
    expect(win.find((r) => r.team === CLUB)).toMatchObject({ points: 13, played: 1, goalsFor: 2, goalsAgainst: 0 });
    expect(win.find((r) => r.team === 'Rovers')).toMatchObject({ points: 10, played: 1, goalsFor: 0, goalsAgainst: 2 });
    const draw = applyResult(table, { opponent: 'Rovers', goalsFor: 1, goalsAgainst: 1 });
    expect([draw[0]!.points, draw[1]!.points]).toEqual([11, 11]);
    const loss = applyResult(table, { opponent: 'Rovers', goalsFor: 0, goalsAgainst: 3 });
    expect([loss[0]!.points, loss[1]!.points]).toEqual([10, 13]);
  });
  it('leaves other teams and the input alone', () => {
    const before = structuredClone(table);
    const after = applyResult(table, { opponent: 'Rovers', goalsFor: 1, goalsAgainst: 0 });
    expect(table).toEqual(before);
    expect(after[2]).toEqual(table[2]);
  });
  it('refuses an unknown opponent, a missing club, and a team playing itself', () => {
    expect(() => applyResult(table, { opponent: 'Nobody', goalsFor: 1, goalsAgainst: 0 })).toThrow(RangeError);
    expect(() => applyResult([row('Rovers', 1), row('United', 1)], { opponent: 'Rovers', goalsFor: 1, goalsAgainst: 0 })).toThrow(RangeError);
    expect(() => applyResult(table, { opponent: CLUB, goalsFor: 1, goalsAgainst: 0 })).toThrow(RangeError);
  });
});

describe('rankTable', () => {
  it('orders by points, then goal difference, then goals scored, then name', () => {
    const ranked = rankTable([row('D', 5, 3, 3), row('C', 5, 6, 4), row('B', 5, 5, 3), row('A', 5, 5, 3), row('Top', 9)]);
    expect(ranked.map((r) => r.team)).toEqual(['Top', 'C', 'A', 'B', 'D']);
  });
  it('gives the same order for any input order', () => {
    const t = [row('A', 3), row('B', 3), row('C', 3), row('D', 1)];
    expect(rankTable([...t].reverse()).map((r) => r.team)).toEqual(rankTable(t).map((r) => r.team));
  });
});

describe('relegationGap (second from the bottom)', () => {
  const league = (ours: number) => [row('A', 30), row('B', 20), row(CLUB, ours), row('C', 8), row('D', 4), row('E', 0)];
  it('is the points we are above the team second from the bottom', () => {
    expect(relegationGap(league(12))).toEqual({ rival: 'D', delta: 8, position: 3, isRival: false });
  });
  it('is negative when we are below that team', () => {
    const table = [row('A', 30), row('B', 20), row('C', 8), row('D', 6), row('E', 5), row(CLUB, 4)];
    expect(relegationGap(table)).toEqual({ rival: 'E', delta: -1, position: 6, isRival: false });
  });
  it('is 0 and flagged when we are that team', () => {
    const table = [row('A', 30), row('B', 20), row('C', 8), row(CLUB, 4), row('E', 0)];
    expect(relegationGap(table)).toEqual({ rival: CLUB, delta: 0, position: 4, isRival: true });
  });
  it('counts a tie on points as 0, and uses goal difference to place us', () => {
    const table = [row('A', 9), row('B', 6), row(CLUB, 3, 1, 5), row('C', 3, 4, 4), row('E', 0)];
    const gap = relegationGap(table)!;
    expect(gap.delta).toBe(0);
    expect(gap.position).toBe(4);
  });
  it('is null with fewer than three teams or without us', () => {
    expect(relegationGap([row(CLUB, 1), row('A', 2)])).toBeNull();
    expect(relegationGap([row('A', 1), row('B', 2), row('C', 3)])).toBeNull();
    expect(relegationGap([])).toBeNull();
  });
  it('moves after a defeat is applied', () => {
    const before = relegationGap(league(10))!;
    const after = relegationGap(applyResult(league(10).map((r) => ({ ...r })), { opponent: 'D', goalsFor: 0, goalsAgainst: 1 }))!;
    expect(after.delta).toBe(before.delta - 3);
  });
});

describe('buildStandings', () => {
  const base = [row(CLUB, 10), row('Rovers', 10), row('United', 5)];
  it('is the baseline plus every match, whatever order the matches come in', () => {
    const a = m('2026-01-01', 1, 0);
    const b = m('2026-01-08', 0, 2, 'United');
    const expected = buildStandings(base, [a, b]);
    expect(buildStandings(base, [b, a])).toEqual(expected);
    expect(expected.find((r) => r.team === CLUB)).toMatchObject({ played: 2, points: 13 });
    expect(expected.find((r) => r.team === 'United')).toMatchObject({ played: 1, points: 8 });
  });
  it('is the baseline when there are no matches, and does not change it', () => {
    const before = structuredClone(base);
    expect(buildStandings(base, [])).toEqual(base);
    buildStandings(base, [m('2026-02-01', 1, 0)]);
    expect(base).toEqual(before);
  });
  it('a match arriving later (a live event) gives the same table as loading everything at once', () => {
    const first = m('2026-03-01', 0, 1);
    const second = m('2026-03-08', 0, 1);
    expect(buildStandings(buildStandings(base, [first]), [second]).find((r) => r.team === CLUB)).toMatchObject({ points: 10 });
    expect(buildStandings(base, [first, second]).find((r) => r.team === CLUB)).toMatchObject({ points: 10 });
  });
});

describe('input schemas', () => {
  it('trim and bound a reaction', () => {
    expect(ReactionInputSchema.safeParse({ matchId: oid(1), clientRequestId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', author: ' Ân ', text: ' hi ', emoji: '😡' })).toMatchObject({ success: true, data: { author: 'Ân', text: 'hi' } });
    expect(ReactionInputSchema.safeParse({ matchId: oid(1), clientRequestId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', author: '', text: 'x', emoji: '😡' }).success).toBe(false);
    expect(ReactionInputSchema.safeParse({ matchId: oid(1), clientRequestId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', author: 'a', text: 'x'.repeat(141), emoji: '😡' }).success).toBe(false);
    expect(ReactionInputSchema.safeParse({ matchId: oid(1), clientRequestId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', author: 'a', text: 'x', emoji: '💩' }).success).toBe(false);
    expect(ReactionInputSchema.safeParse({ matchId: oid(1), clientRequestId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', author: 'a', text: 'x', emoji: '😡', extra: 1 }).success).toBe(false);
  });
  it('bound a match', () => {
    const ok = { date: '2026-01-01', opponent: 'Rovers', home: true, goalsFor: 0, goalsAgainst: 1 };
    expect(MatchInputSchema.safeParse(ok).success).toBe(true);
    expect(MatchInputSchema.safeParse({ ...ok, date: '2026-13-01' }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...ok, goalsFor: -1 }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...ok, goalsFor: 1.5 }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...ok, opponent: '  ' }).success).toBe(false);
  });
});
