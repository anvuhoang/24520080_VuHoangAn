// apps/web/src/state/hubReducer.ts — the whole client state of the hub in ONE pure reducer. No fetch, no clock, no random here:
// the same state and action always give the same answer, so it is tested without a browser. Every path that brings data in
// (first page, own action, real-time event) ends in this function, so the paths cannot disagree.
import type { Dossier } from '@s3t/contracts/dossier';
import type { PulseEvent } from '@s3t/contracts/events';
import type { Match, Reaction } from '@s3t/contracts/football';
import { mergePosts, type Post } from '@s3t/contracts/post';
import type { Reel } from '@s3t/contracts/reel';
import type { TrackerState } from '@s3t/contracts/tracker';

export type ResourceKey = 'posts' | 'reels' | 'dossiers' | 'tracker';
export type Status = 'loading' | 'success' | 'error';
export interface Remote {
  status: Status;
  error: string | null;
}

export interface HubState {
  posts: Post[];
  reels: Reel[];
  dossiers: Dossier[];
  tracker: TrackerState | null;
  remote: Record<ResourceKey, Remote>;
}

const idle: Remote = { status: 'loading', error: null };
export const initialHubState: HubState = {
  posts: [],
  reels: [],
  dossiers: [],
  tracker: null,
  remote: { posts: idle, reels: idle, dossiers: idle, tracker: idle },
};

export type HubAction =
  | { type: 'loading'; key: ResourceKey; force?: boolean }
  | { type: 'failed'; key: ResourceKey; error: string }
  | { type: 'posts/loaded'; posts: readonly Post[] }
  | { type: 'reels/loaded'; reels: readonly Reel[] }
  | { type: 'dossiers/loaded'; dossiers: readonly Dossier[] }
  | { type: 'dossier/loaded'; dossier: Dossier }
  | { type: 'tracker/loaded'; tracker: TrackerState }
  | { type: 'post/added'; post: Post }
  | { type: 'reel/added'; reel: Reel }
  | { type: 'petition/counted'; id: string; signatures: number }
  | { type: 'reaction/added'; reaction: Reaction }
  | { type: 'event'; event: PulseEvent };

interface Dated {
  _id: string;
  createdAt: string;
}

// Newest first; for equal times the larger id first, so the order is total and stable.
function newestFirst(a: Dated, b: Dated): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a._id === b._id ? 0 : a._id < b._id ? 1 : -1;
}

// One entry per _id (the newer copy wins), newest first.
export function mergeDated<T extends Dated>(current: readonly T[], incoming: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of current) byId.set(item._id, item);
  for (const item of incoming) byId.set(item._id, item);
  return [...byId.values()].sort(newestFirst);
}

function mergeById<T extends { id: string }>(current: readonly T[], incoming: readonly T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of current) byId.set(item.id, item);
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
}

// A signature total only grows. A late answer that carries a smaller number (the event of an earlier signature arriving after
// a newer response) must not make the counter go back.
export function withSignatures(dossiers: readonly Dossier[], id: string, signatures: number): Dossier[] {
  return dossiers.map((dossier) => (dossier._id === id ? { ...dossier, signatures: Math.max(dossier.signatures, signatures) } : dossier));
}

const ready: Remote = { status: 'success', error: null };
const settled = (state: HubState, key: ResourceKey): HubState['remote'] => ({ ...state.remote, [key]: ready });

function addMatch(tracker: TrackerState | null, match: Match): TrackerState | null {
  return tracker ? { ...tracker, matches: mergeById(tracker.matches, [match]) } : tracker;
}
function addReaction(tracker: TrackerState | null, reaction: Reaction): TrackerState | null {
  return tracker ? { ...tracker, reactions: mergeById(tracker.reactions, [reaction]) } : tracker;
}

export function hubReducer(state: HubState, action: HubAction): HubState {
  switch (action.type) {
    case 'loading': {
      // a reload of data already on screen keeps it visible instead of flashing a spinner
      if (state.remote[action.key].status === 'success' && !action.force) return state;
      return { ...state, remote: { ...state.remote, [action.key]: { status: 'loading', error: null } } };
    }
    case 'failed':
      return { ...state, remote: { ...state.remote, [action.key]: { status: 'error', error: action.error } } };
    case 'posts/loaded':
      // MERGE, never replace: an event that arrived while the page was loading must not be lost
      return { ...state, posts: mergePosts(state.posts, action.posts), remote: settled(state, 'posts') };
    case 'reels/loaded':
      return { ...state, reels: mergeDated(state.reels, action.reels), remote: settled(state, 'reels') };
    case 'dossiers/loaded':
      // the server's total is the truth for a freshly fetched list, but never lower than a count we already showed
      return {
        ...state,
        dossiers: mergeDated(state.dossiers, action.dossiers).map((dossier) => {
          const known = state.dossiers.find((d) => d._id === dossier._id);
          return known ? { ...dossier, signatures: Math.max(known.signatures, dossier.signatures) } : dossier;
        }),
        remote: settled(state, 'dossiers'),
      };
    case 'dossier/loaded': {
      const known = state.dossiers.find((d) => d._id === action.dossier._id);
      const next = known ? { ...action.dossier, signatures: Math.max(known.signatures, action.dossier.signatures) } : action.dossier;
      return { ...state, dossiers: mergeDated(state.dossiers, [next]) };
    }
    case 'tracker/loaded':
      return {
        ...state,
        tracker: state.tracker
          ? { baseline: action.tracker.baseline, matches: mergeById(state.tracker.matches, action.tracker.matches), reactions: mergeById(state.tracker.reactions, action.tracker.reactions) }
          : action.tracker,
        remote: settled(state, 'tracker'),
      };
    case 'post/added':
      return { ...state, posts: mergePosts(state.posts, [action.post]) };
    case 'reel/added':
      return { ...state, reels: mergeDated(state.reels, [action.reel]) };
    case 'petition/counted':
      return { ...state, dossiers: withSignatures(state.dossiers, action.id, action.signatures) };
    case 'reaction/added':
      return { ...state, tracker: addReaction(state.tracker, action.reaction) };
    case 'event': {
      const { event } = action;
      switch (event.name) {
        case 'post.inserted':
          return hubReducer(state, { type: 'post/added', post: event.data });
        case 'reel.inserted':
          return hubReducer(state, { type: 'reel/added', reel: event.data });
        case 'petition.updated':
          return hubReducer(state, { type: 'petition/counted', id: event.data._id, signatures: event.data.signatures });
        case 'match.inserted':
          return { ...state, tracker: addMatch(state.tracker, event.data) };
        case 'reaction.inserted':
          return hubReducer(state, { type: 'reaction/added', reaction: event.data });
      }
    }
  }
}
