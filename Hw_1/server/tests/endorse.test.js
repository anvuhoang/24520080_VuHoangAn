import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AppealSignature } from '../src/models/AppealSignature.js';
import { EvidenceReel } from '../src/models/EvidenceReel.js';
import { seed } from '../src/seed.js';

const SECRET = 'test-only-voter-secret-of-32-chars!!';
const MISSING = '0'.repeat(24);
let replSet;
let app;
let reel;

const newApp = (options) => createApp({ voterSecret: SECRET, signLimit: { limit: 1000, windowMs: 60_000 }, ...options });
const counter = async () => (await EvidenceReel.findById(reel._id).lean()).endorsements;
const signatures = () => AppealSignature.countDocuments({ reelId: reel._id });

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 }, instanceOpts: [{ launchTimeout: 60_000 }] });
  await mongoose.connect(replSet.getUri('hw1_test'));
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

beforeEach(async () => {
  await seed();
  reel = await EvidenceReel.findOne().sort({ recordedAt: -1 }).lean();
  app = newApp();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all([EvidenceReel.deleteMany({}), AppealSignature.deleteMany({})]);
});

describe('GET /api/v2/reels', () => {
  it('lists the newest first and says which ones this voter signed', async () => {
    const agent = request.agent(app);
    const before = await agent.get('/api/v2/reels').expect(200);
    expect(before.body).toHaveLength(4);
    expect(before.body.map((r) => r.recordedAt)).toEqual([...before.body.map((r) => r.recordedAt)].sort().reverse());
    expect(before.body.every((r) => r.signedByMe === false)).toBe(true);

    await agent.post(`/api/v2/reels/${reel._id}/signatures`).expect(201);
    const after = await agent.get('/api/v2/reels').expect(200);
    expect(after.body.find((r) => r._id === String(reel._id))).toMatchObject({ signedByMe: true, endorsements: 1 });
    expect(after.headers['cache-control']).toBe('private, no-store');

    const stranger = await request(app).get('/api/v2/reels').expect(200);
    expect(stranger.body.every((r) => r.signedByMe === false)).toBe(true);
  });

  it('never exposes a voter fingerprint', async () => {
    const agent = request.agent(app);
    await agent.post(`/api/v2/reels/${reel._id}/signatures`).expect(201);
    const { voterHash } = await AppealSignature.findOne().lean();
    const response = await agent.get('/api/v2/reels');
    expect(response.text).not.toContain(voterHash);
  });
});

describe('endorsement', () => {
  it.each([
    ['POST', 'signatures'],
    ['PATCH', 'endorse']
  ])('%s …/%s counts once and answers 409 the second time', async (method, path) => {
    const agent = request.agent(app);
    const send = () => agent[method.toLowerCase()](`/api/v2/reels/${reel._id}/${path}`);
    expect((await send().expect(201)).body.endorsements).toBe(1);
    expect((await send().expect(409)).body.endorsements).toBe(1);
    expect(await counter()).toBe(1);
    expect(await signatures()).toBe(1);
  });

  it('counts one vote when the same voter sends 10 at once', async () => {
    const first = await request(app).get('/api/v2/reels');
    const cookie = first.headers['set-cookie'][0].split(';')[0];
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => request(app).post(`/api/v2/reels/${reel._id}/signatures`).set('Cookie', cookie))
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, ...Array(9).fill(409)]);
    expect(await counter()).toBe(1);
    expect(await signatures()).toBe(1);
  });

  it('loses no vote when 10 different voters sign at once', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => request(app).post(`/api/v2/reels/${reel._id}/signatures`))
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    expect(await counter()).toBe(10);
    expect(await signatures()).toBe(10);
  });

  it('keeps nothing when the signature cannot be written, so the voter can try again', async () => {
    const agent = request.agent(app);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(AppealSignature, 'create').mockRejectedValueOnce(new Error('disk full'));
    const failed = await agent.post(`/api/v2/reels/${reel._id}/signatures`).expect(500);
    expect(failed.body).toEqual({ error: 'Internal server error' });
    expect(await counter()).toBe(0);
    await agent.post(`/api/v2/reels/${reel._id}/signatures`).expect(201);
    expect(await counter()).toBe(1);
  });

  it('answers 400 to a bad id and 404 to a reel that does not exist, writing nothing', async () => {
    await request(app).post('/api/v2/reels/abc/signatures').expect(400);
    await request(app).post(`/api/v2/reels/${MISSING}/signatures`).expect(404);
    expect(await AppealSignature.countDocuments()).toBe(0);
  });

  it('limits signatures per address', async () => {
    const limited = newApp({ signLimit: { limit: 2, windowMs: 60_000 } });
    const send = () => request(limited).post(`/api/v2/reels/${reel._id}/signatures`);
    await send().expect(201);
    await send().expect(201);
    const third = await send().expect(429);
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(0);
    expect(await counter()).toBe(2);
  });
});

describe('seed', () => {
  it('does not add or change anything when reels exist', async () => {
    expect(await seed()).toBe(0);
    expect(await EvidenceReel.countDocuments()).toBe(4);
  });
});
