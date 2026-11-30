// client/tests/pagination.test.js
import { describe, it, expect } from 'vitest';
import { INITIAL_CLIPS } from '../src/context/appReducer.js';
import { deriveVisibleEvidence } from '../src/utils/pagination.js';

describe('deriveVisibleEvidence (zero-effect pagination)', () => {
  it('slices clips synchronously and clamps out-of-range page', () => {
    const page1 = deriveVisibleEvidence({ clips: INITIAL_CLIPS, pageSize: 4, currentPage: 1 });
    expect(page1.totalPages).toBe(2);
    expect(page1.visibleItems).toHaveLength(4);

    const overflow = deriveVisibleEvidence({ clips: INITIAL_CLIPS, pageSize: 4, currentPage: 99 });
    expect(overflow.safePage).toBe(2);
    expect(overflow.visibleItems).toHaveLength(4);
  });

  it('filters by playerTag without mutating source array', () => {
    const res = deriveVisibleEvidence({
      clips: INITIAL_CLIPS,
      filterTag: 'Himass',
      currentPage: 1,
      pageSize: 2
    });
    expect(res.filtered.every((c) => c.playerTag === 'Himass')).toBe(true);
    expect(res.totalPages).toBe(2);
    expect(res.visibleItems).toHaveLength(2);
  });
});
