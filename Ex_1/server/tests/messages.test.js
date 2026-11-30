// server/tests/messages.test.js
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { Message } from '../models/Message.js';

describe('Messages API, Firebase Bearer Auth Guard & CORS', () => {
  let mongod;
  let app;
  let pusher;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  beforeEach(async () => {
    await Message.deleteMany({});
    pusher = { trigger: vi.fn().mockResolvedValue(undefined) };
    app = createApp({
      clientOrigin: 'http://localhost:5173',
      verifyIdToken: async (token) => {
        if (token === 'valid-token') {
          return { uid: 'u-1', name: 'Vu Hoang An' };
        }
        throw new Error('Invalid token');
      },
      pusher
    });
  });

  it('blocks unauthenticated POST with HTTP 401 before touching MongoDB', async () => {
    const resMissing = await request(app)
      .post('/api/v2/rooms/appeal-hub/messages')
      .send({ text: 'Hello' });
    expect(resMissing.status).toBe(401);

    const resInvalid = await request(app)
      .post('/api/v2/rooms/appeal-hub/messages')
      .set('Authorization', 'Bearer bad-token')
      .send({ text: 'Hello' });
    expect(resInvalid.status).toBe(401);

    expect(await Message.countDocuments()).toBe(0);
  });

  it('persists message and broadcasts via Pusher when token is valid', async () => {
    const res = await request(app)
      .post('/api/v2/rooms/appeal-hub/messages')
      .set('Authorization', 'Bearer valid-token')
      .send({ text: '  #JusticeForHimassTanVuu  ' });

    expect(res.status).toBe(201);
    expect(res.body.text).toBe('#JusticeForHimassTanVuu');
    expect(res.body.senderUid).toBe('u-1');
    expect(pusher.trigger).toHaveBeenCalledWith(
      'room-appeal-hub',
      'chat-message',
      expect.objectContaining({ text: '#JusticeForHimassTanVuu' })
    );

    const listRes = await request(app).get('/api/v2/rooms/appeal-hub/messages');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
  });

  it('returns 400 on empty text and 404 on unknown room, with explicit CORS origin', async () => {
    const emptyRes = await request(app)
      .post('/api/v2/rooms/appeal-hub/messages')
      .set('Authorization', 'Bearer valid-token')
      .send({ text: '   ' });
    expect(emptyRes.status).toBe(400);

    const unknownRoom = await request(app).get('/api/v2/rooms/unknown-room/messages');
    expect(unknownRoom.status).toBe(404);

    const corsRes = await request(app)
      .get('/api/v2/rooms/appeal-hub/messages')
      .set('Origin', 'http://localhost:5173');
    expect(corsRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});
