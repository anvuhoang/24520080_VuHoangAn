// server/tests/reels.test.js
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { EvidenceReel } from '../models/EvidenceReel.js';

describe('Express 5 + Mongoose 8 Reels API & Atomic $inc', () => {
  let mongod;
  let app;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    app = createApp({ clientOrigin: 'http://localhost:5173' });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod.stop();
  });

  beforeEach(async () => {
    await EvidenceReel.deleteMany({});
  });

  it('returns seeded reels from GET /api/v2/reels', async () => {
    await EvidenceReel.create({
      title: 'Himass 60fps Handcam',
      playerTag: 'Himass',
      videoUrl: 'https://example.com/reel.mp4',
      fps: 60,
      verticalRecoilDeg: 14.2,
      endorsements: 10
    });

    const res = await request(app).get('/api/v2/reels');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].endorsements).toBe(10);
  });

  it('atomically increments endorsements across 10 concurrent PATCH requests with zero lost updates', async () => {
    const reel = await EvidenceReel.create({
      title: 'TanVuu Concurrent Test',
      playerTag: 'TanVuu',
      videoUrl: 'https://example.com/reel2.mp4',
      fps: 59.9,
      verticalRecoilDeg: 13.4,
      endorsements: 0
    });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app).patch(`/api/v2/reels/${reel._id}/endorse`)
      )
    );

    results.forEach((res) => expect(res.status).toBe(200));

    const finalDoc = await EvidenceReel.findById(reel._id).lean();
    expect(finalDoc.endorsements).toBe(10);
  });

  it('returns 404 for missing reel and 400 for invalid ObjectId', async () => {
    const missingId = new mongoose.Types.ObjectId().toString();
    const res404 = await request(app).patch(`/api/v2/reels/${missingId}/endorse`);
    expect(res404.status).toBe(404);

    const res400 = await request(app).patch('/api/v2/reels/not-an-id/endorse');
    expect(res400.status).toBe(400);
  });
});
