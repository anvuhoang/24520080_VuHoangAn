// Homework/Hw_4/web/src/feed/realtime.ts — where new posts come from while the page is open.
import Pusher from 'pusher-js';
import type { PusherSettings } from '../env.ts';

export const POSTS_CHANNEL = 'posts';
export const POST_INSERTED = 'inserted';

export interface RealtimeSource {
  // calls onPost with every raw payload; returns a function that tears EVERYTHING down
  subscribe(onPost: (payload: unknown) => void): () => void;
}

export function createPusherSource(settings: PusherSettings): RealtimeSource {
  return {
    subscribe(onPost) {
      const pusher = new Pusher(settings.key, {
        cluster: settings.cluster,
        ...(settings.host
          ? { wsHost: settings.host, wsPort: settings.port ?? 80, wssPort: settings.port ?? 443, forceTLS: false, enabledTransports: ['ws'] as const, disableStats: true }
          : {}),
      });
      const channel = pusher.subscribe(POSTS_CHANNEL);
      channel.bind(POST_INSERTED, onPost);
      return () => {
        channel.unbind_all();
        pusher.unsubscribe(POSTS_CHANNEL);
        pusher.disconnect();
      };
    },
  };
}
