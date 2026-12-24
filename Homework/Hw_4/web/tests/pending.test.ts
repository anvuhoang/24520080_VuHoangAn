// Homework/Hw_4/web/tests/pending.test.ts — the pure parts of the optimistic publisher: the reducer and the hiding of a pending
// card once its real post is in the feed.
import { describe, expect, it } from 'vitest';
import { pendingReducer, withoutPublished, type PendingItem } from '../src/upload/usePendingEvidence.ts';
import { post } from './fakes.ts';

const item = (id: string, extra: Partial<PendingItem> = {}): PendingItem => ({ id, caption: id, previewUrl: `blob:${id}`, publicId: null, status: 'sending', progress: 0, error: null, ...extra });

describe('pendingReducer', () => {
  it('puts a new card first', () => {
    expect(pendingReducer([item('a')], { type: 'add', item: item('b') }).map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('records the public id once the API has signed', () => {
    expect(pendingReducer([item('a')], { type: 'signed', id: 'a', publicId: 'evidence/u/x' })[0]?.publicId).toBe('evidence/u/x');
  });

  it('moves the progress of the one card only', () => {
    const next = pendingReducer([item('a'), item('b')], { type: 'progress', id: 'b', progress: 0.5 });
    expect(next.map((i) => i.progress)).toEqual([0, 0.5]);
  });

  it('ignores progress that arrives after the card failed (a late event cannot revive it)', () => {
    const next = pendingReducer([item('a', { status: 'failed', error: 'x', progress: 0.3 })], { type: 'progress', id: 'a', progress: 0.9 });
    expect(next[0]?.progress).toBe(0.3);
  });

  it('a failure keeps the card and says why; retry sends it again from zero without the old error', () => {
    const failed = pendingReducer([item('a', { progress: 0.7 })], { type: 'failed', id: 'a', error: 'The storage refused the file (403).' });
    expect(failed[0]).toMatchObject({ status: 'failed', error: 'The storage refused the file (403).' });
    expect(pendingReducer(failed, { type: 'retry', id: 'a' })[0]).toMatchObject({ status: 'sending', progress: 0, error: null });
  });

  it('removes a card, and does not change its input', () => {
    const list = [item('a'), item('b')];
    expect(pendingReducer(list, { type: 'remove', id: 'a' }).map((i) => i.id)).toEqual(['b']);
    expect(list).toHaveLength(2);
  });
});

describe('withoutPublished', () => {
  const real = post(5, { mediaUrl: 'https://res.cloudinary.test/demo/image/upload/evidence/alice/abc.png' });

  it('hides the card whose real post is already in the feed', () => {
    expect(withoutPublished([item('a', { publicId: 'evidence/alice/abc' })], [real])).toEqual([]);
  });

  it('keeps a card that is not signed yet, and a card for another file', () => {
    expect(withoutPublished([item('a')], [real])).toHaveLength(1);
    expect(withoutPublished([item('a', { publicId: 'evidence/alice/other' })], [real])).toHaveLength(1);
  });
});
