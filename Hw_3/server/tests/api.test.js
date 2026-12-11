import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
import { createRateLimit } from '../src/middleware/rateLimit.js';
import { Message } from '../src/models/Message.js';

const USERS = { 'a.a.a': { uid: 'u1', name: 'Khiem' }, 'b.b.b': { uid: 'u2' } };
const verifyIdToken = async (token) => {
  if (!USERS[token]) throw new Error('bad token');
  return USERS[token];
};
const authorizeChannel = (socketId, channel) => ({ auth: `key:signed:${socketId}:${channel}` });
const make = (options) => createApp({ verifyIdToken, authorizeChannel, ...options });

const URL = '/api/rooms/appeal/messages';
const as = (test, token = 'a.a.a') => test.set('Authorization', `Bearer ${token}`);
const body = (text, clientId = 'client-id-1') => ({ text, clientId });

let replica;
beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replica.getUri('hw3-api'));
  await Message.init();
});
afterAll(async () => {
  await mongoose.disconnect();
  await replica.stop({ doCleanup: true, force: true });
});
beforeEach(() => Message.deleteMany({}));

describe('the token guard', () => {
  it.each([
    ['no header', undefined],
    ['not a bearer', 'Basic a.a.a'],
    ['not a token', 'Bearer nonsense'],
    ['a rejected token', 'Bearer x.y.z']
  ])('answers 401 for %s on every protected route and stores nothing', async (_name, header) => {
    const app = make();
    const calls = [request(app).get(URL), request(app).post(URL).send(body('hi')), request(app).post('/api/pusher/auth').send({})];
    for (const call of calls) {
      const res = await (header ? call.set('Authorization', header) : call);
      expect(res.status).toBe(401);
    }
    expect(await Message.countDocuments()).toBe(0);
  });
});

describe('the token guard and the verifier', () => {
  it('hands only something shaped like a token to the verifier', async () => {
    const spy = vi.fn(verifyIdToken);
    const app = make({ verifyIdToken: spy });
    await request(app).get(URL);
    await request(app).get(URL).set('Authorization', 'Basic a.a.a');
    await request(app).get(URL).set('Authorization', 'Bearer nonsense');
    expect(spy).not.toHaveBeenCalled();
    await as(request(app).get(URL));
    expect(spy).toHaveBeenCalledWith('a.a.a');
  });
});

describe('messages', () => {
  it('takes the author from the token, not from the body', async () => {
    const res = await as(request(make()).post(URL)).send({ ...body(' hello '), senderUid: 'admin', senderName: 'Admin' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ roomId: 'appeal', senderUid: 'u1', senderName: 'Khiem', text: 'hello' });
  });

  it('keeps the rooms apart and returns history oldest first', async () => {
    const app = make();
    await as(request(app).post(URL)).send(body('one', 'client-id-1'));
    await as(request(app).post(URL)).send(body('two', 'client-id-2'));
    await as(request(app).post('/api/rooms/tactical/messages')).send(body('other room', 'client-id-3'));
    const res = await as(request(app).get(URL), 'b.b.b');
    expect(res.body.map((message) => message.text)).toEqual(['one', 'two']);
  });

  it('stores a retried request once', async () => {
    const app = make();
    const [first, again] = await Promise.all([1, 2].map(() => as(request(app).post(URL)).send(body('once'))));
    expect([first.status, again.status].sort()).toEqual([200, 201]);
    expect(first.body._id).toBe(again.body._id);
    expect(await Message.countDocuments()).toBe(1);
  });

  it.each([body(''), body('   '), body('x'.repeat(501)), { text: 5, clientId: 'client-id-1' }, { text: 'hi' }, body('hi', { $ne: 1 })])(
    'refuses %j',
    async (payload) => {
      const res = await as(request(make()).post(URL)).send(payload);
      expect(res.status).toBe(400);
    }
  );

  it('knows only the two rooms', async () => {
    const res = await as(request(make()).get('/api/rooms/secret/messages'));
    expect(res.status).toBe(404);
  });

  it('limits one user without blocking another', async () => {
    const app = make({ rateLimit: createRateLimit({ limit: 1 }) });
    await as(request(app).post(URL)).send(body('one'));
    const blocked = await as(request(app).post(URL)).send(body('two', 'client-id-2'));
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    const other = await as(request(app).post(URL), 'b.b.b').send(body('three', 'client-id-3'));
    expect(other.status).toBe(201);
  });
});

describe('channel authorization', () => {
  const ask = (channel, socket = '1.2') =>
    as(request(make()).post('/api/pusher/auth')).type('form').send({ socket_id: socket, channel_name: channel });

  it('signs only the two room channels', async () => {
    expect((await ask('private-room-appeal')).body).toEqual({ auth: 'key:signed:1.2:private-room-appeal' });
    expect((await ask('private-room-secret')).status).toBe(403);
    expect((await ask('private-room-appeal', '1.2:private-x')).status).toBe(400);
  });
});

describe('configuration', () => {
  const env = { MONGODB_URI: 'm', FIREBASE_PROJECT_ID: 'p', PUSHER_APP_ID: '1', PUSHER_KEY: 'k', PUSHER_SECRET: 's' };

  it('refuses to start without a secret', () => {
    expect(() => readConfig({ ...env, PUSHER_SECRET: '' })).toThrow('PUSHER_SECRET');
  });

  it('refuses the unsigned-token emulator in production', () => {
    expect(() => readConfig({ ...env, NODE_ENV: 'production', FIREBASE_AUTH_EMULATOR_HOST: 'x' })).toThrow('EMULATOR');
  });
});
