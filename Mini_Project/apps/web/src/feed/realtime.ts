// apps/web/src/feed/realtime.ts — where live changes come from while the page is open: ONE Pusher channel, one event name per kind.
import Pusher from 'pusher-js';
import { PULSE_CHANNEL, PULSE_EVENT_NAMES } from '@s3t/contracts/events';
import type { PusherSettings } from '../env.ts';

export interface RealtimeSource {
  // calls onEvent with every raw event (name and payload, not yet trusted); returns a function that tears EVERYTHING down
  subscribe(onEvent: (name: string, payload: unknown) => void): () => void;
}

export function createPusherSource(settings: PusherSettings): RealtimeSource {
  return {
    subscribe(onEvent) {
      const pusher = new Pusher(settings.key, {
        cluster: settings.cluster,
        ...(settings.host
          ? { wsHost: settings.host, wsPort: settings.port ?? 80, wssPort: settings.port ?? 443, forceTLS: false, enabledTransports: ['ws'] as const, disableStats: true }
          : {}),
      });
      const channel = pusher.subscribe(PULSE_CHANNEL);
      for (const name of PULSE_EVENT_NAMES) channel.bind(name, (payload: unknown) => onEvent(name, payload));
      return () => {
        channel.unbind_all();
        pusher.unsubscribe(PULSE_CHANNEL);
        pusher.disconnect();
      };
    },
  };
}
