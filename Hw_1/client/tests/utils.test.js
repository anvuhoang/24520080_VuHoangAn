import { describe, expect, it } from 'vitest';
import { filterReels } from '../src/utils/filterReels.js';
import { fpsState, zoneDelta } from '../src/utils/telemetry.js';
import { REELS } from './fixtures.js';

describe('fpsState', () => {
  it.each([
    [60, 'NOMINAL'],
    [59.4, 'NOMINAL'],
    [59.39, 'MARGINAL'],
    [55, 'MARGINAL'],
    [54.99, 'DESYNC'],
    [Number.NaN, 'DESYNC']
  ])('%s fps is %s', (fps, state) => expect(fpsState(fps)).toBe(state));
});

describe('zoneDelta', () => {
  it('compares with the average of the same server only', () => {
    const other = { server: 'KRJP', verticalRecoilDeg: 90 };
    expect(zoneDelta(REELS[0], [...REELS, other])).toBe(-5);
    expect(zoneDelta(other, [...REELS, other])).toBe(0);
    expect(zoneDelta(REELS[0], [])).toBe(0);
  });
});

describe('filterReels', () => {
  it('combines both filters and does not change the list', () => {
    const copy = structuredClone(REELS);
    expect(filterReels(REELS, { player: 'All', stage: 'All' })).toHaveLength(2);
    expect(filterReels(REELS, { player: 'TanVuu', stage: 'Group Stage' }).map((r) => r._id)).toEqual(['b2']);
    expect(filterReels(REELS, { player: 'TanVuu', stage: 'Grand Finals' })).toEqual([]);
    expect(REELS).toEqual(copy);
  });
});
