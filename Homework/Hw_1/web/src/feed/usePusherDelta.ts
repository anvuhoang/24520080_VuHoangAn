// Homework/Hw_1/web/src/feed/usePusherDelta.ts — Sprint 1's delta hook. An event carries ONE post; it is validated and handed to the
// feed, which merges it by _id. The feed is never fetched again because of an event.
import { useEffect } from 'react';
import { PostSchema, type Post } from '@hw1/contracts/post';
import type { RealtimeSource } from './realtime.ts';

// `onPost` must keep its identity (useCallback), otherwise every render would unsubscribe and subscribe again.
export function usePusherDelta(source: RealtimeSource | null, onPost: (post: Post) => void): void {
  useEffect(() => {
    if (!source) return undefined;
    return source.subscribe((payload) => {
      const parsed = PostSchema.safeParse(payload);
      if (parsed.success) onPost(parsed.data); // anything else is not a post and is dropped
    });
  }, [source, onPost]);
}
