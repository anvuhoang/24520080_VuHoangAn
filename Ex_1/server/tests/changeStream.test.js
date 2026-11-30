// server/tests/changeStream.test.js
import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { watchMessages } from '../changeStream.js';

describe('watchMessages Change Stream pipeline', () => {
  it('broadcasts inserted document with stringified _id and cleans up stream', async () => {
    const fakeStream = new EventEmitter();
    fakeStream.close = vi.fn();

    const FakeMessageModel = {
      watch: vi.fn(() => fakeStream)
    };
    const pusher = { trigger: vi.fn().mockResolvedValue(undefined) };
    const onError = vi.fn();

    const stop = watchMessages(FakeMessageModel, pusher, onError);

    expect(FakeMessageModel.watch).toHaveBeenCalledWith(
      [{ $match: { operationType: 'insert' } }],
      { fullDocument: 'updateLookup' }
    );

    fakeStream.emit('change', {
      fullDocument: {
        _id: { toString: () => 'abc123' },
        roomId: 'appeal-hub',
        senderUid: 'u-1',
        senderName: 'An',
        role: 'supporter',
        text: 'Telemetry verified',
        createdAt: '2026-11-30T00:00:00Z'
      }
    });

    await Promise.resolve();
    expect(pusher.trigger).toHaveBeenCalledWith('room-appeal-hub', 'chat-message', {
      _id: 'abc123',
      roomId: 'appeal-hub',
      senderUid: 'u-1',
      senderName: 'An',
      role: 'supporter',
      text: 'Telemetry verified',
      createdAt: '2026-11-30T00:00:00Z'
    });

    const err = new Error('Stream interrupted');
    fakeStream.emit('error', err);
    expect(onError).toHaveBeenCalledWith(err);

    stop();
    expect(fakeStream.close).toHaveBeenCalledTimes(1);
  });
});
