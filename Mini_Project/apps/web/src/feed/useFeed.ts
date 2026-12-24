// apps/web/src/feed/useFeed.ts — the evidence feed: the posts live in the hub state; this hook loads them and adds own posts.
// First page, real-time events and the post the user just made all go through the same reducer, so there is one card per _id.
import { useCallback } from 'react';
import type { Post } from '@s3t/contracts/post';
import { useHubDispatch, useHubState } from '../state/HubContext.tsx';
import { useLoader } from '../state/useLoader.ts';

export interface Feed {
  status: 'loading' | 'success' | 'error';
  posts: Post[];
  error: string | null;
  addPost: (post: Post) => void;
  retry: () => void;
}

export function useFeed(): Feed {
  const { posts } = useHubState();
  const dispatch = useHubDispatch();
  const { status, error, retry } = useLoader('posts');
  const addPost = useCallback((post: Post) => dispatch({ type: 'post/added', post }), [dispatch]);
  return { status, error, posts, addPost, retry };
}
