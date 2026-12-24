// apps/web/tests/reducer.test.ts — the hub reducer is pure: these tests need no DOM.
import { describe, expect, it } from 'vitest';
import { hubReducer, initialHubState, mergeDated, type HubState } from '../src/state/hubReducer.ts';
import { BASELINE, dossier, match, oid, reaction, reel, trackerState } from './data.ts';
import { post } from './fakes.ts';

const withDossiers = (...d: ReturnType<typeof dossier>[]): HubState => ({ ...initialHubState, dossiers: d });

describe('hubReducer', () => {
  it('merges loaded posts with the ones an event already brought in, one per _id, newest first', () => {
    const afterEvent = hubReducer(initialHubState, { type: 'event', event: { name: 'post.inserted', data: post(5) } });
    const loaded = hubReducer(afterEvent, { type: 'posts/loaded', posts: [post(4), post(5), post(3)] });
    expect(loaded.posts.map((p) => p._id)).toEqual([post(5)._id, post(4)._id, post(3)._id]);
    expect(loaded.remote.posts.status).toBe('success');
  });

  it('keeps data on screen while it reloads, and shows loading again only on a forced retry', () => {
    const loaded = hubReducer(initialHubState, { type: 'reels/loaded', reels: [reel(1)] });
    expect(hubReducer(loaded, { type: 'loading', key: 'reels' })).toBe(loaded);
    expect(hubReducer(loaded, { type: 'loading', key: 'reels', force: true }).remote.reels.status).toBe('loading');
  });

  it('records a failure with its message', () => {
    const failed = hubReducer(initialHubState, { type: 'failed', key: 'dossiers', error: 'Database is down.' });
    expect(failed.remote.dossiers).toEqual({ status: 'error', error: 'Database is down.' });
  });

  it('a petition total only grows: a late, smaller number cannot make the counter go back', () => {
    const state = withDossiers(dossier(1, { signatures: 50 }));
    const lower = hubReducer(state, { type: 'event', event: { name: 'petition.updated', data: { _id: oid(1), signatures: 49 } } });
    expect(lower.dossiers[0]?.signatures).toBe(50);
    const higher = hubReducer(state, { type: 'event', event: { name: 'petition.updated', data: { _id: oid(1), signatures: 51 } } });
    expect(higher.dossiers[0]?.signatures).toBe(51);
  });

  it('a petition event for another dossier changes nothing', () => {
    const state = withDossiers(dossier(1), dossier(2));
    const next = hubReducer(state, { type: 'petition/counted', id: oid(2), signatures: 999 });
    expect(next.dossiers.find((d) => d._id === oid(1))?.signatures).toBe(10);
    expect(next.dossiers.find((d) => d._id === oid(2))?.signatures).toBe(999);
  });

  it('a freshly fetched dossier list never lowers a total that is already shown', () => {
    const state = withDossiers(dossier(1, { signatures: 80 }));
    const next = hubReducer(state, { type: 'dossiers/loaded', dossiers: [dossier(1, { signatures: 70 }), dossier(2)] });
    expect(next.dossiers.find((d) => d._id === oid(1))?.signatures).toBe(80);
    expect(next.dossiers).toHaveLength(2);
  });

  it('a live match and a live reaction join the tracker; before it has loaded they are ignored (the fetch brings them)', () => {
    const before = hubReducer(initialHubState, { type: 'event', event: { name: 'match.inserted', data: match(1, 0, 1) } });
    expect(before.tracker).toBeNull();
    const loaded = hubReducer(initialHubState, { type: 'tracker/loaded', tracker: trackerState([match(1, 0, 1)]) });
    const withMatch = hubReducer(loaded, { type: 'event', event: { name: 'match.inserted', data: match(2, 0, 2) } });
    const twice = hubReducer(withMatch, { type: 'event', event: { name: 'match.inserted', data: match(2, 0, 2) } });
    expect(twice.tracker?.matches.map((m) => m.id)).toEqual([oid(1), oid(2)]);
    const withReaction = hubReducer(twice, { type: 'event', event: { name: 'reaction.inserted', data: reaction(7, oid(2)) } });
    expect(withReaction.tracker?.reactions).toHaveLength(1);
  });

  it('reloading the tracker keeps the matches an event added in the meantime', () => {
    const live = hubReducer(hubReducer(initialHubState, { type: 'tracker/loaded', tracker: trackerState([match(1, 0, 1)]) }), { type: 'event', event: { name: 'match.inserted', data: match(2, 0, 1) } });
    const reloaded = hubReducer(live, { type: 'tracker/loaded', tracker: { baseline: BASELINE, matches: [match(1, 0, 1)], reactions: [] } });
    expect(reloaded.tracker?.matches).toHaveLength(2);
  });

  it('mergeDated sorts newest first and breaks a tie by id', () => {
    const a = reel(1, { createdAt: '2026-12-02T10:00:00.000Z' });
    const b = reel(2, { createdAt: '2026-12-02T10:00:00.000Z' });
    expect(mergeDated([a], [b]).map((r) => r._id)).toEqual([b._id, a._id]);
  });
});
