// Homework/Hw_1/api/src/realtime.ts — publishing post events to Pusher Channels. Best effort: a post is saved even if the event is lost.
import Pusher from 'pusher';
import type { PusherConfig } from './config.ts';

export const POSTS_CHANNEL = 'posts';
export const POST_INSERTED = 'inserted';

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
