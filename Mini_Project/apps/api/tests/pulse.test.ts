// apps/api/tests/pulse.test.ts — reels, dossiers and the petition counter, the tracker, idempotency, change streams, headers and the site.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MAX_VIDEO_BYTES } from '@s3t/contracts/media';
import { PULSE_CHANNEL } from '@s3t/contracts/events';
import { TrackerStateSchema } from '@s3t/contracts/tracker';
import { createApp } from '../src/app.ts';
import { watchChanges, type Watcher } from '../src/changeStreams.ts';
import { ALL_MODELS, models } from '../src/models.ts';
import { seed } from '../src/seed.ts';
import { PNG_BYTES, VIDEO_CDN, fakeCloudinary, fakeVerifyIdToken, recordingPublisher, type FakeCloudinary } from './helpers.ts';

const MP4 = Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.from('isom0000', 'latin1'), Buffer.alloc(64)]);
const U1 = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const U2 = '3f2504e0-4f89-41d3-9a0c-0305e82c3302';
const as = (token: string) => ({ Authorization: `Bearer ${token}` });

let mongod: MongoMemoryReplSet;
let cloud: FakeCloudinary;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 }, instanceOpts: [{ launchTimeout: 60_000 }] });
  await mongoose.connect(mongod.getUri());
  await Promise.all(ALL_MODELS.map((model) => model.init()));
}, 120_000);
afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
beforeEach(async () => {
  await Promise.all([models.Post.deleteMany({}), models.Reel.deleteMany({}), models.Dossier.deleteMany({}), models.Signature.deleteMany({}), models.Match.deleteMany({}), models.Reaction.deleteMany({})]);
  cloud = fakeCloudinary();
  app = createApp({ models, verifyIdToken: fakeVerifyIdToken, media: cloud.media, adminUids: ['alice'] });
});

async function upload(kind: 'image' | 'video', token = 'token-alice', file: Buffer = kind === 'video' ? MP4 : PNG_BYTES, type = kind === 'video' ? 'video/mp4' : 'image/png') {
  const res = await request(app).post('/api/v2/media/sign').set(as(token)).send({ kind, mimeType: type, size: file.length });
  expect(res.status).toBe(200);
  const form = new FormData();
  for (const field of ['apiKey:api_key', 'timestamp:timestamp', 'signature:signature', 'publicId:public_id', 'allowedFormats:allowed_formats']) {
    const [from, to] = field.split(':') as [string, string];
    form.set(to, String(res.body[from]));
  }
  form.set('file', new Blob([file], { type }));
  expect((await cloud.fetch(res.body.uploadUrl, { method: 'POST', body: form })).status).toBe(200);
  return res.body as { publicId: string; uploadUrl: string; allowedFormats: string; resourceType: string };
}

describe('media signing for two kinds', () => {
  it('signs a video into the reels folder with video formats and the video endpoint', async () => {
    const res = await request(app).post('/api/v2/media/sign').set(as('token-alice')).send({ kind: 'video', mimeType: 'video/mp4', size: 1000 });
    expect(res.status).toBe(200);
    expect(res.body.publicId).toMatch(/^reels\/alice\/[0-9a-f-]{36}$/);
    expect(res.body.allowedFormats).toBe('mp4,webm,mov');
    expect(res.body.uploadUrl).toMatch(/\/video\/upload$/);
    expect(res.body.resourceType).toBe('video');
  });
  it('refuses a video over 50 MB and an image type for a video', async () => {
    const big = await request(app).post('/api/v2/media/sign').set(as('token-alice')).send({ kind: 'video', mimeType: 'video/mp4', size: MAX_VIDEO_BYTES + 1 });
    expect(big.status).toBe(400);
    const wrong = await request(app).post('/api/v2/media/sign').set(as('token-alice')).send({ kind: 'video', mimeType: 'image/png', size: 10 });
    expect(wrong.status).toBe(400);
  });
});

describe('POST /api/v2/reels', () => {
  const body = (publicId: string, clientRequestId = U1) => ({ caption: ' POV round 3 ', publicId, clientRequestId });
  const post = (b: object, token = 'token-alice') => request(app).post('/api/v2/reels').set(as(token)).send(b);

  it('creates a reel: the URL comes from Cloudinary, the poster from the URL, the author from the token', async () => {
    const { publicId } = await upload('video');
    const res = await post({ ...body(publicId), telemetry: [{ t: 0, x: 0, y: 0 }, { t: 0.5, x: 0.2, y: 0.5 }] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ authorUid: 'alice', caption: 'POV round 3', videoUrl: `${VIDEO_CDN}/${publicId}.mp4`, posterUrl: `${VIDEO_CDN}/${publicId}.jpg` });
    expect(res.body.telemetry).toHaveLength(2);
  });
  it('a repeated request id returns the same reel with 200 and stores one', async () => {
    const { publicId } = await upload('video');
    const first = await post(body(publicId));
    const again = await post(body(publicId));
    expect([first.status, again.status]).toEqual([201, 200]);
    expect(again.body._id).toBe(first.body._id);
    expect(await models.Reel.countDocuments()).toBe(1);
  });
  it('two simultaneous submits of one request id make one reel', async () => {
    const { publicId } = await upload('video');
    const results = await Promise.all([post(body(publicId)), post(body(publicId)), post(body(publicId))]);
    expect(results.every((r) => r.status === 200 || r.status === 201)).toBe(true);
    expect(new Set(results.map((r) => r.body._id)).size).toBe(1);
    expect(await models.Reel.countDocuments()).toBe(1);
  });
  it('refuses another user’s file, an image as a reel, an oversize video (and deletes it), a bad telemetry and a client URL', async () => {
    const mine = await upload('video');
    expect((await post(body(mine.publicId), 'token-bob')).status).toBe(400);
    const image = await upload('image');
    expect((await post(body(image.publicId))).status).toBe(400);
    const big = await upload('video');
    cloud.assets.set(big.publicId, { bytes: MAX_VIDEO_BYTES + 1, format: 'mp4' });
    expect((await post(body(big.publicId, U2))).status).toBe(400);
    expect(cloud.assets.has(big.publicId)).toBe(false);
    expect((await post({ ...body(mine.publicId, U2), telemetry: [{ t: 1, x: 0, y: 0 }, { t: 0, x: 0, y: 0 }] })).status).toBe(400);
    expect((await post({ ...body(mine.publicId, U2), videoUrl: 'https://evil.example/v.mp4' })).status).toBe(400);
    expect(await models.Reel.countDocuments()).toBe(0);
  });
  it('needs a Bearer token, and lists newest first', async () => {
    expect((await request(app).post('/api/v2/reels').send({})).status).toBe(401);
    const a = await upload('video');
    const b = await upload('video');
    await post(body(a.publicId, U1));
    await post(body(b.publicId, U2));
    const list = await request(app).get('/api/v2/reels');
    expect(list.status).toBe(200);
    expect(list.body.map((r: { caption: string }) => r.caption)).toHaveLength(2);
    expect(new Date(list.body[0].createdAt).getTime()).toBeGreaterThanOrEqual(new Date(list.body[1].createdAt).getTime());
  });
});

describe('idempotent posts', () => {
  const post = (b: object, token = 'token-alice') => request(app).post('/api/v2/posts').set(as(token)).send(b);
  it('the same client request id gives the same post, once', async () => {
    const { publicId } = await upload('image');
    const first = await post({ caption: 'x', publicId, clientRequestId: U1 });
    const again = await post({ caption: 'x', publicId, clientRequestId: U1 });
    expect([first.status, again.status]).toEqual([201, 200]);
    expect(again.body._id).toBe(first.body._id);
    expect(await models.Post.countDocuments()).toBe(1);
  });
  it('request ids of two people do not collide', async () => {
    const a = await upload('image', 'token-alice');
    const b = await upload('image', 'token-bob');
    expect((await post({ caption: 'x', publicId: a.publicId, clientRequestId: U1 })).status).toBe(201);
    expect((await post({ caption: 'x', publicId: b.publicId, clientRequestId: U1 }, 'token-bob')).status).toBe(201);
  });
  it('has the unique indexes that make it true', async () => {
    const keys = (await models.Post.collection.indexes()).map((i) => JSON.stringify(i.key));
    expect(keys).toContain('{"createdAt":-1,"_id":-1}');
    expect(keys).toContain('{"authorUid":1,"clientRequestId":1}');
    const reelKeys = (await models.Reel.collection.indexes()).map((i) => JSON.stringify(i.key));
    expect(reelKeys).toContain('{"authorUid":1,"clientRequestId":1}');
  });
});

describe('dossiers and the petition counter', () => {
  const create = (token = 'token-alice') => request(app).post('/api/v2/dossiers').set(as(token)).send({ title: 'Review', summary: 'A review.', evidence: [{ claim: 'It was asked.', source: 'https://example.com/a' }] });
  const sign = (id: string, token = 'token-bob') => request(app).post(`/api/v2/dossiers/${id}/sign`).set(as(token));

  it('only an administrator publishes a dossier', async () => {
    expect((await create('token-bob')).status).toBe(403);
    expect((await request(app).post('/api/v2/dossiers').send({})).status).toBe(401);
    const ok = await create();
    expect(ok.status).toBe(201);
    expect(ok.body.signatures).toBe(0);
  });
  it('lists dossiers, reads one, and answers 404 for an unknown or malformed id', async () => {
    const { body } = await create();
    expect((await request(app).get('/api/v2/dossiers')).body).toHaveLength(1);
    expect((await request(app).get(`/api/v2/dossiers/${body._id}`)).body.title).toBe('Review');
    expect((await request(app).get(`/api/v2/dossiers/${'0'.repeat(24)}`)).status).toBe(404);
    expect((await request(app).get('/api/v2/dossiers/not-an-id')).status).toBe(404);
    expect((await request(app).get('/api/v2/dossiers/%7B%24ne%3A1%7D')).status).toBe(404);
  });
  it('counts a signature once: the second try is 200 and alreadySigned, and the total does not move', async () => {
    const { body } = await create();
    const first = await sign(body._id);
    expect(first.status).toBe(201);
    expect(first.body).toEqual({ signatures: 1, alreadySigned: false });
    const second = await sign(body._id);
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ signatures: 1, alreadySigned: true });
    expect(await models.Signature.countDocuments()).toBe(1);
  });
  it('needs a Bearer token and an existing dossier', async () => {
    const { body } = await create();
    expect((await request(app).post(`/api/v2/dossiers/${body._id}/sign`)).status).toBe(401);
    expect((await sign('0'.repeat(24))).status).toBe(404);
  });
  it('is exact under a burst: five simultaneous signatures of one person count 1, signatures of different people all count', async () => {
    const { body } = await create();
    const burst = await Promise.all(Array.from({ length: 5 }, () => sign(body._id, 'token-bob')));
    expect(burst.every((r) => r.status === 200 || r.status === 201)).toBe(true);
    expect((await models.Dossier.findById(body._id).lean())?.signatures).toBe(1);
    const others = await Promise.all([sign(body._id, 'token-alice'), sign(body._id, 'token-long')]);
    expect(others.map((r) => r.status)).toEqual([201, 201]);
    expect((await models.Dossier.findById(body._id).lean())?.signatures).toBe(3);
    expect(await models.Signature.countDocuments()).toBe(3);
  });
});

describe('the Man Dan FC tracker', () => {
  const MATCH = { date: '2026-04-05', opponent: 'Westfield', home: false, goalsFor: 0, goalsAgainst: 2 };
  const record = (b: object, token = 'token-alice') => request(app).post('/api/v2/tracker/matches').set(as(token)).send(b);

  it('serves a state the shared schema accepts, with the baseline table', async () => {
    await seed(models);
    const res = await request(app).get('/api/v2/tracker');
    const state = TrackerStateSchema.parse(res.body);
    expect(state.baseline).toHaveLength(8);
    expect(state.matches).toHaveLength(4);
  });
  it('seeds once only', async () => {
    expect(await seed(models)).toEqual({ matches: 4, dossiers: 1 });
    expect(await seed(models)).toEqual({ matches: 0, dossiers: 0 });
  });
  it('only an administrator records a match; an unknown opponent or the club itself is refused', async () => {
    expect((await record(MATCH, 'token-bob')).status).toBe(403);
    expect((await request(app).post('/api/v2/tracker/matches').send(MATCH)).status).toBe(401);
    expect((await record({ ...MATCH, opponent: 'Nobody FC' })).status).toBe(400);
    expect((await record({ ...MATCH, opponent: 'Man Dan FC' })).status).toBe(400);
    expect((await record({ ...MATCH, goalsFor: -1 })).status).toBe(400);
    expect(await models.Match.countDocuments()).toBe(0);
    expect((await record(MATCH)).status).toBe(201);
  });
  it('a reaction needs sign-in and a real match, and a repeated request id gives the same reaction', async () => {
    const match = (await record(MATCH)).body;
    const reaction = { matchId: match.id, clientRequestId: U1, author: 'Lan', text: 'We go again.', emoji: '🙏' };
    const post = (b: object, token = 'token-bob') => request(app).post('/api/v2/tracker/reactions').set(as(token)).send(b);
    expect((await request(app).post('/api/v2/tracker/reactions').send(reaction)).status).toBe(401);
    expect((await post({ ...reaction, matchId: '0'.repeat(24) })).status).toBe(404);
    expect((await post({ ...reaction, text: '' })).status).toBe(400);
    const first = await post(reaction);
    const again = await post(reaction);
    expect([first.status, again.status]).toEqual([201, 200]);
    expect(again.body.id).toBe(first.body.id);
    expect(await models.Reaction.countDocuments()).toBe(1);
    expect(first.body).not.toHaveProperty('authorUid');
  });
});

describe('change streams → Pusher', () => {
  let watcher: Watcher;
  let publisher: ReturnType<typeof recordingPublisher>;
  beforeEach(async () => {
    publisher = recordingPublisher();
    watcher = watchChanges(models, publisher);
    await watcher.ready;
  });
  const settle = async (until: () => boolean) => {
    for (let i = 0; i < 100 && !until(); i++) await new Promise((r) => setTimeout(r, 50));
  };
  afterAll(async () => watcher?.close());

  it('publishes what the database accepted, in the shared event shapes', async () => {
    const post = await request(app).post('/api/v2/posts').set(as('token-alice')).send({ caption: 'x', publicId: (await upload('image')).publicId });
    await settle(() => publisher.events.length >= 1);
    expect(publisher.events).toEqual([{ channel: PULSE_CHANNEL, event: 'post.inserted', data: post.body }]);
    await watcher.close();
  });
  it('a signature is a petition event with only the new total; a title change is not an event', async () => {
    const dossier = (await request(app).post('/api/v2/dossiers').set(as('token-alice')).send({ title: 'T', summary: 'S', evidence: [] })).body;
    await request(app).post(`/api/v2/dossiers/${dossier._id}/sign`).set(as('token-bob'));
    await models.Dossier.updateOne({ _id: dossier._id }, { $set: { title: 'New title' } });
    await settle(() => publisher.events.length >= 1);
    await new Promise((r) => setTimeout(r, 300));
    expect(publisher.events).toEqual([{ channel: PULSE_CHANNEL, event: 'petition.updated', data: { _id: dossier._id, signatures: 1 } }]);
    await watcher.close();
  });
  it('publishes a match, a reaction and a reel; an event that cannot be delivered does not break the write', async () => {
    const failing = watchChanges(models, { publish: async () => { throw new Error('Pusher 503'); } }, () => {});
    await failing.ready;
    const match = (await request(app).post('/api/v2/tracker/matches').set(as('token-alice')).send({ date: '2026-04-05', opponent: 'Westfield', home: true, goalsFor: 1, goalsAgainst: 0 })).body;
    expect(match.id).toBeTruthy();
    await request(app).post('/api/v2/tracker/reactions').set(as('token-bob')).send({ matchId: match.id, clientRequestId: U1, author: 'Lan', text: 'Yes.', emoji: '😂' });
    const reel = await upload('video');
    await request(app).post('/api/v2/reels').set(as('token-alice')).send({ caption: 'c', publicId: reel.publicId, clientRequestId: U2 });
    await settle(() => publisher.events.length >= 3);
    expect(publisher.events.map((e) => e.event).sort()).toEqual(['match.inserted', 'reaction.inserted', 'reel.inserted']);
    expect(await models.Match.countDocuments()).toBe(1);
    await failing.close();
    await watcher.close();
  });
});

describe('headers and the site', () => {
  it('sends a strict content security policy, and HSTS only in production', async () => {
    const dev = await request(app).get('/api/health');
    const csp = String(dev.headers['content-security-policy']);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(dev.headers['strict-transport-security']).toBeUndefined();
    const prod = createApp({ models, verifyIdToken: fakeVerifyIdToken, media: undefined, production: true });
    expect((await request(prod).get('/api/health')).headers['strict-transport-security']).toBe('max-age=63072000; includeSubDomains; preload');
  });
  it('the test-only extra origins reach connect, image and media sources, and never scripts, styles or frames', async () => {
    const local = createApp({ models, verifyIdToken: fakeVerifyIdToken, media: undefined, cspConnectExtra: ['http://127.0.0.1:9099', 'ws://127.0.0.1:6001'] });
    const csp = String((await request(local).get('/api/health')).headers['content-security-policy']);
    const directive = (name: string) => csp.match(new RegExp(`${name} [^;]*`))?.[0] ?? '';
    expect(directive('connect-src')).toContain('http://127.0.0.1:9099');
    expect(directive('connect-src')).toContain('ws://127.0.0.1:6001');
    expect(directive('img-src')).toContain('http://127.0.0.1:9099');
    expect(directive('media-src')).toContain('http://127.0.0.1:9099');
    expect(directive('img-src')).not.toContain('ws://'); // a websocket origin cannot host an image
    for (const name of ['default-src', 'script-src', 'style-src', 'frame-ancestors', 'base-uri', 'form-action', 'object-src']) expect(directive(name)).not.toContain('127.0.0.1');
  });
  it('serves the built page for client routes, long-cached assets, and a real 404 for a missing file', async () => {
    const dist = mkdtempSync(join(tmpdir(), 'pulse-dist-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>Pulse</title>');
    writeFileSync(join(dist, 'assets', 'app-abc.js'), 'console.log(1)');
    writeFileSync(join(dist, 'llms.txt'), '# S3T Pulse');
    const site = createApp({ models, verifyIdToken: fakeVerifyIdToken, media: undefined, webDist: dist });
    expect((await request(site).get('/dossier/abc')).text).toContain('<title>Pulse</title>');
    expect((await request(site).get('/')).status).toBe(200);
    const asset = await request(site).get('/assets/app-abc.js');
    expect(asset.headers['cache-control']).toMatch(/immutable/);
    expect((await request(site).get('/llms.txt')).text).toBe('# S3T Pulse');
    expect((await request(site).get('/assets/missing.js')).status).toBe(404);
    expect((await request(site).get('/missing.png')).status).toBe(404);
    const api404 = await request(site).get('/api/v2/nope');
    expect(api404.status).toBe(404);
    expect(api404.headers['content-type']).toMatch(/json/);
  });
});
