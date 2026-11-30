// client/tests/appReducer.test.js
import { describe, it, expect } from 'vitest';
import { ACTION_TYPES, INITIAL_STATE, appReducer } from '../src/context/appReducer.js';

describe('appReducer', () => {
  it('toggles theme immutably without mutating initial state', () => {
    const next = appReducer(INITIAL_STATE, { type: ACTION_TYPES.TOGGLE_THEME });
    expect(next.theme).toBe('light');
    expect(INITIAL_STATE.theme).toBe('dark');
    expect(next).not.toBe(INITIAL_STATE);
  });

  it('resets currentPage to 1 when filter changes', () => {
    const paged = appReducer(INITIAL_STATE, { type: ACTION_TYPES.SET_PAGE, payload: 2 });
    expect(paged.currentPage).toBe(2);
    const filtered = appReducer(paged, { type: ACTION_TYPES.SET_FILTER, payload: 'Himass' });
    expect(filtered.filterTag).toBe('Himass');
    expect(filtered.currentPage).toBe(1);
  });

  it('appends messages and deduplicates identical _id', () => {
    const msg = { _id: 'm-1', text: 'Verify 60fps handcam', senderName: 'An' };
    const s1 = appReducer(INITIAL_STATE, { type: ACTION_TYPES.APPEND_MESSAGE, payload: msg });
    const s2 = appReducer(s1, { type: ACTION_TYPES.APPEND_MESSAGE, payload: msg });
    expect(s1.messages).toHaveLength(1);
    expect(s2.messages).toHaveLength(1);
    expect(s2).toBe(s1);
  });

  it('updates endorsements for matching reel id immutably', () => {
    const targetId = INITIAL_STATE.evidenceList[0]._id;
    const before = INITIAL_STATE.evidenceList[0].endorsements;
    const next = appReducer(INITIAL_STATE, {
      type: ACTION_TYPES.ENDORSE_REEL,
      payload: { id: targetId }
    });
    expect(next.evidenceList[0].endorsements).toBe(before + 1);
    expect(INITIAL_STATE.evidenceList[0].endorsements).toBe(before);
  });
});
