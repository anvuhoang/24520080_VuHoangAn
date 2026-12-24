// apps/api/src/changeStreams.ts — MongoDB change streams → Pusher. The database is the single source of events: every route only writes,
// and whatever the database accepted is what the browsers hear about, in the shape the shared schemas describe.
// Change streams need a replica set (MongoDB Atlas always is one).
import type { mongo } from 'mongoose';
import type { PulseEventName } from '@s3t/contracts/events';
import { PULSE_CHANNEL, type Publisher } from './realtime.ts';
import { toMatchDto, toPostDto, toReactionDto, toReelDto, type Models } from './models.ts';

type ChangeStream = mongo.ChangeStream;
type ChangeStreamDocument = mongo.ChangeStreamDocument;
type Document = mongo.Document;
type Full = Record<string, unknown>;

interface Watch {
  name: string;
  collection: { watch(pipeline: Document[], options: { fullDocument: 'updateLookup' }): ChangeStream };
  operations: string[];
  // null: this change is not an event (for example an update that did not touch the petition counter)
  event(full: Full, change: ChangeStreamDocument): { name: PulseEventName; data: unknown } | null;
}

// the models' documents are plain objects here: the mappers only read the fields they name
const as = <T>(full: Full) => full as unknown as T;

export function buildWatches(models: Models): Watch[] {
  return [
    { name: 'posts', collection: models.Post.collection, operations: ['insert'], event: (f) => ({ name: 'post.inserted', data: toPostDto(as(f)) }) },
    { name: 'reels', collection: models.Reel.collection, operations: ['insert'], event: (f) => ({ name: 'reel.inserted', data: toReelDto(as(f)) }) },
    { name: 'matches', collection: models.Match.collection, operations: ['insert'], event: (f) => ({ name: 'match.inserted', data: toMatchDto(as(f)) }) },
    { name: 'reactions', collection: models.Reaction.collection, operations: ['insert'], event: (f) => ({ name: 'reaction.inserted', data: toReactionDto(as(f)) }) },
    {
      name: 'dossiers',
      collection: models.Dossier.collection,
      operations: ['update', 'replace'],
      event: (f, change) => {
        // only a change of the counter is a petition event (an update of the title is not)
        const touched = change.operationType === 'update' ? Object.keys(change.updateDescription.updatedFields ?? {}) : ['signatures'];
        if (!touched.includes('signatures')) return null;
        return { name: 'petition.updated', data: { _id: String(f['_id']), signatures: f['signatures'] } };
      },
    },
  ];
}

export interface Watcher {
  // resolves when every stream is open on the server: a write after this point is not missed
  ready: Promise<void>;
  close(): Promise<void>;
}

export function watchChanges(models: Models, publisher: Publisher, log: (message: string) => void = () => {}): Watcher {
  const streams = new Set<ChangeStream>();
  let closed = false;

  // Where to start listening: "now", as the server sees it. A write made right after watchChanges() returns is then never missed,
  // whatever the timing of the cursor, and a reopened stream continues after the last event it delivered.
  const open = async (watch: Watch, from: { startAtOperationTime: mongo.Timestamp } | { resumeAfter: unknown }): Promise<void> => {
    const stream = watch.collection.watch([{ $match: { operationType: { $in: watch.operations } } }], { fullDocument: 'updateLookup', ...from } as { fullDocument: 'updateLookup' });
    streams.add(stream);
    let token: unknown = 'resumeAfter' in from ? from.resumeAfter : undefined;
    stream.on('change', (change: ChangeStreamDocument) => {
      token = change._id;
      const full = 'fullDocument' in change ? (change.fullDocument as Full | null | undefined) : undefined;
      if (!full) return;
      const event = watch.event(full, change);
      if (!event) return;
      publisher.publish(PULSE_CHANNEL, event.name, event.data).catch((error: unknown) => log(`[realtime] publish failed: ${(error as Error).message}`));
    });
    stream.on('error', (error: Error) => {
      // never log the message of the driver as such: it can carry a connection string
      log(`[realtime] change stream "${watch.name}" stopped (${error.name}); reopening`);
      streams.delete(stream);
      if (!closed && token !== undefined) setTimeout(() => void open(watch, { resumeAfter: token }), 2000).unref();
    });
  };

  const ready = (async () => {
    const reply = (await models.Post.db.db?.command({ ping: 1 })) as { operationTime?: mongo.Timestamp } | undefined;
    if (!reply?.operationTime) throw new Error('This MongoDB is not a replica set: change streams are not available.');
    const from = { startAtOperationTime: reply.operationTime };
    await Promise.all(buildWatches(models).map((watch) => open(watch, from)));
  })();
  return {
    ready,
    async close() {
      closed = true;
      await Promise.all([...streams].map((stream) => stream.close().catch(() => undefined)));
      streams.clear();
    },
  };
}
