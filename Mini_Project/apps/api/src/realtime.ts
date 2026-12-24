// apps/api/src/realtime.ts — publishing to Pusher Channels. Best effort: a saved document is never lost because an event was.
import Pusher from 'pusher';
import { PULSE_CHANNEL } from '@s3t/contracts/events';
import type { PusherConfig } from './config.ts';

export { PULSE_CHANNEL };

export interface Publisher {
  publish(channel: string, event: string, data: unknown): Promise<void>;
}

export const noopPublisher: Publisher = { publish: async () => {} };

export function createPusherPublisher(config: PusherConfig): Publisher {
  const pusher = new Pusher({
    appId: config.appId,
    key: config.key,
    secret: config.secret,
    cluster: config.cluster,
    useTLS: config.useTLS,
    ...(config.host ? { host: config.host } : {}),
    ...(config.port ? { port: config.port } : {}),
  });
  return {
    async publish(channel, event, data) {
      await pusher.trigger(channel, event, data);
    },
  };
}
