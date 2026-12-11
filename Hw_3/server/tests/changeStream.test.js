import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { watchMessages } from '../src/changeStream.js';
import { Message } from '../src/models/Message.js';

let replica;
let watcher;
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replica.getUri('hw3-stream'));
  await Message.init();
});
afterEach(async () => {
  await watcher?.stop();
  await Message.deleteMany({});
});
afterAll(async () => {
  await mongoose.disconnect();
  await replica.stop({ doCleanup: true, force: true });
});

let sequence = 0;
const post = (roomId, text) =>
  Message.create({ roomId, text, senderUid: 'u1', senderName: 'Khiem', clientId: `client-${(sequence += 1)}` });
const start = async (options) => {
  watcher = watchMessages({ Model: Message, retryMs: 20, onError: vi.fn(), ...options });
  await watcher.ready;
  return watcher;
};

describe('the change stream', () => {
  it('publishes inserts of the two rooms, in order, and nothing else', async () => {
    const publish = vi.fn(async () => {});
    await start({ publish });
    await post('appeal', 'first');
    await Message.collection.insertOne({ roomId: 'secret', text: 'no', createdAt: new Date() });
    await post('tactical', 'second');
    await Message.updateMany({}, { text: 'edited' });
    await vi.waitFor(() => expect(publish).toHaveBeenCalledTimes(2));
    expect(publish.mock.calls.map(([message]) => [message.roomId, message.text])).toEqual([
      ['appeal', 'first'],
      ['tactical', 'second']
    ]);
  });

  it('retries a failed publish and keeps the order', async () => {
    const sent = [];
    let failures = 2;
    await start({
      publish: async (message) => {
        if (failures > 0) {
          failures -= 1;
          throw new Error('Pusher is down');
        }
        sent.push(message.text);
      }
    });
    await post('appeal', 'first');
    await post('appeal', 'second');
    await vi.waitFor(() => expect(sent).toEqual(['first', 'second']));
  });

  it('reopens a broken stream and delivers what was written in between, once', async () => {
    const sent = [];
    const real = Message.collection.watch.bind(Message.collection);
    const streams = [];
    const spy = vi.spyOn(Message.collection, 'watch').mockImplementation((...args) => {
      streams.push(real(...args));
      return streams.at(-1);
    });
    await start({ publish: async (message) => sent.push(message.text), retryMs: 200 });
    await post('appeal', 'before');
    await vi.waitFor(() => expect(sent).toEqual(['before']));
    await streams[0].close(); // the connection breaks
    await post('appeal', 'while down');
    await vi.waitFor(() => expect(sent).toEqual(['before', 'while down']));
    expect(streams.length).toBeGreaterThan(1);
    spy.mockRestore();
  });
});
