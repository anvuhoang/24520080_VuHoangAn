// Scoped MongoDB change stream -> room channels. It survives errors: a failed publish is retried, a broken stream is
// reopened from the last delivered event, and a resume point that left the oplog is dropped.
import { setTimeout as sleep } from 'node:timers/promises';
import { toPublic } from './models/Message.js';
import { ROOM_IDS } from './rooms.js';

const HISTORY_LOST = 286;
const PIPELINE = [{ $match: { operationType: 'insert', 'fullDocument.roomId': { $in: ROOM_IDS } } }];

export function watchMessages({ Model, publish, onError = console.error, retryMs = 500, attempts = 5 }) {
  const stopping = new AbortController();
  const { signal } = stopping;
  let stream = null;
  let token = null;
  let markReady;
  const ready = new Promise((resolve) => (markReady = resolve));
  const pause = (ms) => sleep(ms, undefined, { signal }).catch(() => {});

  async function deliver(change) {
    for (let attempt = 1; !signal.aborted; attempt += 1) {
      try {
        await publish(toPublic(change.fullDocument));
        break;
      } catch (error) {
        onError(error);
        // the message is stored; a page that reconnects reads it from the history
        if (attempt >= attempts) break;
        await pause(retryMs * attempt);
      }
    }
    token = change._id;
  }

  async function run() {
    let delay = retryMs;
    while (!signal.aborted) {
      stream = Model.collection.watch(PIPELINE, token ? { resumeAfter: token } : {});
      try {
        const first = await stream.tryNext(); // opens the cursor
        token ??= stream.resumeToken;
        markReady();
        if (first) await deliver(first);
        while (!signal.aborted) await deliver(await stream.next());
      } catch (error) {
        if (signal.aborted) break;
        onError(error);
        if (error.code === HISTORY_LOST) token = null;
        await pause(delay);
        delay = Math.min(delay * 2, 30_000);
      } finally {
        await stream.close().catch(() => {});
      }
    }
  }

  const done = run();
  return {
    ready,
    async stop() {
      stopping.abort();
      await stream?.close().catch(() => {});
      await done;
    }
  };
}
