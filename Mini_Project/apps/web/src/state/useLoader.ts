// apps/web/src/state/useLoader.ts — load one resource into the hub when a page opens. The request is aborted when the page goes away.
import { useCallback, useEffect, useState } from 'react';
import { fetchDossiers, fetchPosts, fetchReels, fetchTracker } from '../api/client.ts';
import { useHubDispatch, useHubState } from './HubContext.tsx';
import type { HubAction, Remote, ResourceKey } from './hubReducer.ts';

const LOADERS: Record<ResourceKey, (signal: AbortSignal) => Promise<HubAction>> = {
  posts: async (signal) => ({ type: 'posts/loaded', posts: await fetchPosts(signal) }),
  reels: async (signal) => ({ type: 'reels/loaded', reels: await fetchReels(signal) }),
  dossiers: async (signal) => ({ type: 'dossiers/loaded', dossiers: await fetchDossiers(signal) }),
  tracker: async (signal) => ({ type: 'tracker/loaded', tracker: await fetchTracker(signal) }),
};

export function useLoader(key: ResourceKey): Remote & { retry: () => void } {
  const dispatch = useHubDispatch();
  const remote = useHubState().remote[key];
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: 'loading', key });
    LOADERS[key](controller.signal).then(
      (action) => {
        if (!controller.signal.aborted) dispatch(action);
      },
      (error: unknown) => {
        if (!controller.signal.aborted) dispatch({ type: 'failed', key, error: (error as Error).message });
      }
    );
    return () => controller.abort();
  }, [dispatch, key, attempt]);

  const retry = useCallback(() => {
    dispatch({ type: 'loading', key, force: true });
    setAttempt((n) => n + 1);
  }, [dispatch, key]);

  return { ...remote, retry };
}
