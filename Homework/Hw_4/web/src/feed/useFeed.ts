// Homework/Hw_4/web/src/feed/useFeed.ts — the feed: the first page from the API, plus posts that arrive later (events, own posts).
// All three go through mergePosts, so there is one card per _id and the order cannot differ between the paths.
import { useCallback, useEffect, useState } from 'react';
import { mergePosts, type Post } from '@hw4/contracts/post';
import { fetchPosts } from '../api/client.ts';
import type { RealtimeSource } from './realtime.ts';
import { usePusherDelta } from './usePusherDelta.ts';

export interface Feed {
  status: 'loading' | 'success' | 'error';
  posts: Post[];
  error: string | null;
  addPost: (post: Post) => void;
  retry: () => void;
}

export function useFeed(realtime: RealtimeSource | null): Feed {
  const [state, setState] = useState<Pick<Feed, 'status' | 'posts' | 'error'>>({ status: 'loading', posts: [], error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchPosts(controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return;
        // MERGE, never replace: an event that arrived while the page was loading must not be lost
        setState((previous) => ({ status: 'success', posts: mergePosts(previous.posts, page), error: null }));
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ ...previous, status: 'error', error: (error as Error).message }));
      }
    );
    return () => controller.abort();
  }, [attempt]);

  const addPost = useCallback((post: Post) => setState((previous) => ({ ...previous, posts: mergePosts(previous.posts, [post]) })), []);

  usePusherDelta(realtime, addPost);

  const retry = useCallback(() => {
    setState((previous) => ({ ...previous, status: 'loading', error: null }));
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, addPost, retry };
}
