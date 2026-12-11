// Exercise/Ex_1/tests/api.test.ts — the API against a real MongoDB (mongodb-memory-server) through Mongoose 8.
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_UPLOAD_BYTES } from '@lab6/contracts/media';
import { createApp } from '../src/app.ts';
import { Post } from '../src/models.ts';
import { CDN, EXE_BYTES, JPEG_BYTES, PNG_BYTES, fakeStorage, fakeVerifyIdToken, recordingPublisher, type FakeStorage } from './helpers.ts';

const ORIGIN = 'http://localhost:5173';
let mongod: MongoMemoryServer;
let storage: FakeStorage;
let publisher: ReturnType<typeof recordingPublisher>;
let log: ReturnType<typeof vi.fn<(message: string) => void>>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(mongod.getUri());
  await Post.init();
}, 120_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

beforeEach(async () => {
  await Post.deleteMany({});
  storage = fakeStorage();
  publisher = recordingPublisher();
  log = vi.fn<(message: string) => void>();
  app = createApp({ Post, verifyIdToken: fakeVerifyIdToken, storage, publisher, clientOrigin: ORIGIN, log });
});

const as = (token: string) => ({ Authorization: `Bearer ${token}` });
const sign = (body: unknown, token = 'token-alice') => request(app).post('/api/v2/media/sign').set(as(token)).send(body as object);

// Sign, "upload", and return the public URL, the way the browser does it
async function uploaded(token = 'token-alice', mimeType = 'image/png') {
  const res = await sign({ mimeType, size: 1000 }, token);
  storage.uploaded.add(res.body.key);
  return res.body.publicUrl as string;
}
const createPost = (body: unknown, token = 'token-alice') => request(app).post('/api/v2/posts').set(as(token)).send(body as object);

describe('the Bearer guard', () => {
  it.each([
    ['no Authorization header', {}],
    ['"Bearer" with no token', { Authorization: 'Bearer' }],
    ['"Bearer " with an empty token', { Authorization: 'Bearer ' }],
    ['a Basic header', { Authorization: 'Basic YWxpY2U6cHc=' }],
    ['two tokens', { Authorization: 'Bearer token-alice token-bob' }],
    ['another word before "Bearer"', { Authorization: 'Token Bearer token-alice' }],
    ['a token the verifier rejects', { Authorization: 'Bearer forged.jwt.value' }],
  ])('answers 401 for %s, on every mutation', async (_label, headers) => {
    for (const [path, body] of [
      ['/api/v2/media/sign', { mimeType: 'image/png', size: 10 }],
      ['/api/v2/posts', { caption: 'x', mediaUrl: `${CDN}/evidence/alice/a.png` }],
      ['/api/v2/avatar', {}],
    ] as const) {
      const res = await request(app).post(path).set(headers).send(body);
      expect(res.status, path).toBe(401);
      expect(res.headers['www-authenticate'], path).toMatch(/^Bearer/);
    }
    expect(storage.signed).toHaveLength(0);
  });

  it('does not tell the client why a token was rejected', async () => {
    const res = await request(app).post('/api/v2/media/sign').set(as('forged')).send({ mimeType: 'image/png', size: 10 });
    expect(res.body.error).toBe('The ID token is not valid.');
    expect(JSON.stringify(res.body)).not.toMatch(/expired|Firebase/);
  });

  it('refuses a verified token whose uid is not a safe storage name', async () => {
    expect((await sign({ mimeType: 'image/png', size: 10 }, 'token-unsafe')).status).toBe(401);
  });
});

describe('POST /api/v2/media/sign', () => {
  it('signs a short-lived upload under the user own folder, with a random name', async () => {
    const res = await sign({ mimeType: 'image/png', size: 2048 });
    expect(res.status).toBe(200);
    expect(res.body.key).toMatch(/^evidence\/alice\/[0-9a-f-]{36}\.png$/);
    expect(res.body.publicUrl).toBe(`${CDN}/${res.body.key}`);
    expect(res.body.expiresIn).toBe(120);
    expect(res.body.requiredHeaders).toEqual({ 'Content-Type': 'image/png' });
    expect(storage.signed[0]).toEqual({ key: res.body.key, contentType: 'image/png', contentLength: 2048, expiresIn: 120 });
  });

  it('gives a different key to two uploads at once (no overwrite)', async () => {
    const [a, b] = await Promise.all([sign({ mimeType: 'image/jpeg', size: 10 }), sign({ mimeType: 'image/jpeg', size: 10 })]);
    expect(a.body.key).not.toBe(b.body.key);
    expect(a.body.key.endsWith('.jpg')).toBe(true);
  });

  it('accepts exactly 5 MB', async () => {
    expect((await sign({ mimeType: 'image/webp', size: MAX_UPLOAD_BYTES })).status).toBe(200);
  });

  it.each([
    ['one byte over 5 MB', { mimeType: 'image/png', size: MAX_UPLOAD_BYTES + 1 }],
    ['an SVG', { mimeType: 'image/svg+xml', size: 10 }],
    ['an HTML page', { mimeType: 'text/html', size: 10 }],
    ['a GIF', { mimeType: 'image/gif', size: 10 }],
    ['size 0', { mimeType: 'image/png', size: 0 }],
    ['a negative size', { mimeType: 'image/png', size: -5 }],
    ['a fractional size', { mimeType: 'image/png', size: 1.5 }],
    ['a size as text', { mimeType: 'image/png', size: '10' }],
    ['a chosen key', { mimeType: 'image/png', size: 10, key: 'evidence/bob/x.png' }],
    ['an empty body', {}],
  ])('answers 400 with the issues for %s, and signs nothing', async (_label, body) => {
    const res = await sign(body);
    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.issues)).toBe(true);
    expect(storage.signed).toHaveLength(0);
  });

  it('answers 503 when the server has no storage configured', async () => {
    const bare = createApp({ Post, verifyIdToken: fakeVerifyIdToken, storage: undefined, clientOrigin: ORIGIN });
    expect((await request(bare).post('/api/v2/media/sign').set(as('token-alice')).send({ mimeType: 'image/png', size: 1 })).status).toBe(503);
  });
});

describe('POST /api/v2/posts', () => {
  it('creates a post with the author from the token and publishes it once', async () => {
    const mediaUrl = await uploaded();
    const res = await createPost({ caption: '  Round 14 replay  ', mediaUrl });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ authorUid: 'alice', username: 'Alice', caption: 'Round 14 replay', mediaUrl });
    expect(Object.keys(res.body).sort()).toEqual(['_id', 'authorUid', 'caption', 'createdAt', 'mediaUrl', 'username']);
    expect(publisher.events).toEqual([{ channel: 'posts', event: 'inserted', data: res.body }]);
  });

  it('uses the email name when the token has no display name', async () => {
    const mediaUrl = await uploaded('token-bob');
    expect((await createPost({ caption: 'hi', mediaUrl }, 'token-bob')).body.username).toBe('bob');
  });

  it('refuses a body that tries to set the author or the date (400) and stores nothing', async () => {
    const mediaUrl = await uploaded();
    for (const extra of [{ authorUid: 'bob' }, { username: 'Admin' }, { createdAt: '2000-01-01T00:00:00Z' }, { _id: 'f'.repeat(24) }]) {
      expect((await createPost({ caption: 'x', mediaUrl, ...extra })).status).toBe(400);
    }
    expect(await Post.countDocuments()).toBe(0);
  });

  it.each([
    ['a link to another site', 'https://evil.example/evidence/alice/a.png'],
    ['an upload of another user', `${CDN}/evidence/bob/a.png`],
    ['a path that climbs out of the user folder', `${CDN}/evidence/alice/../bob/a.png`],
    ['the CDN root', `${CDN}/a.png`],
    ['a javascript: URL', 'javascript:alert(1)'],
  ])('refuses %s as media (400)', async (_label, mediaUrl) => {
    expect((await createPost({ caption: 'x', mediaUrl })).status).toBe(400);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('cuts a display name from the token to the 60 characters a username may have', async () => {
    const res = await createPost({ caption: 'x', mediaUrl: await uploaded('token-long') }, 'token-long');
    expect(res.status).toBe(201);
    expect(res.body.username).toHaveLength(60);
  });

  it('refuses a path that climbs out of the own folder, even if such an object exists', async () => {
    // a browser would resolve the "..", and show the file of another user as this user's evidence
    storage.uploaded.add('evidence/alice/../bob/x.png');
    const res = await createPost({ caption: 'x', mediaUrl: `${CDN}/evidence/alice/../bob/x.png` });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/your own uploads/);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('refuses a signed key whose upload never arrived', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 });
    expect((await createPost({ caption: 'x', mediaUrl: res.body.publicUrl })).status).toBe(400);
  });

  it.each([
    ['no caption', { mediaUrl: `${CDN}/evidence/alice/a.png` }],
    ['a caption of spaces', { caption: '   ', mediaUrl: `${CDN}/evidence/alice/a.png` }],
    ['a caption over 500 characters', { caption: 'x'.repeat(501), mediaUrl: `${CDN}/evidence/alice/a.png` }],
  ])('answers 400 for %s', async (_label, body) => {
    expect((await createPost(body)).status).toBe(400);
  });

  it('still answers 201 when the real-time event fails, and logs it', async () => {
    const failing = createApp({ Post, verifyIdToken: fakeVerifyIdToken, storage, clientOrigin: ORIGIN, log, publisher: { publish: async () => { throw new Error('Pusher 503'); } } });
    const mediaUrl = await uploaded();
    expect((await request(failing).post('/api/v2/posts').set(as('token-alice')).send({ caption: 'x', mediaUrl })).status).toBe(201);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Pusher 503'));
    expect(await Post.countDocuments()).toBe(1);
  });
});

describe('GET /api/v2/posts', () => {
  async function seed(n: number) {
    for (let i = 0; i < n; i++) {
      await Post.create({ authorUid: 'alice', username: 'Alice', caption: `post ${i}`, mediaUrl: `${CDN}/evidence/alice/${i}.png`, createdAt: new Date(Date.UTC(2026, 11, 11, 10, i)) });
    }
  }

  it('returns the newest first, without internal fields', async () => {
    await seed(3);
    const res = await request(app).get('/api/v2/posts');
    expect(res.status).toBe(200);
    expect(res.body.map((p: { caption: string }) => p.caption)).toEqual(['post 2', 'post 1', 'post 0']);
    expect(JSON.stringify(res.body)).not.toMatch(/__v|updatedAt/);
  });

  it('orders two posts of the same instant by _id, the larger first', async () => {
    const createdAt = new Date('2026-12-01T00:00:00.000Z');
    const ids = ['000000000000000000000001', '000000000000000000000002'];
    await Post.collection.insertMany(
      ids.map((id) => ({ _id: new mongoose.Types.ObjectId(id), authorUid: 'alice', username: 'Alice', caption: id, mediaUrl: `${CDN}/a.png`, createdAt }))
    );
    const res = await request(app).get('/api/v2/posts');
    expect(res.body.map((post: { _id: string }) => post._id)).toEqual([...ids].reverse());
  });

  it('pages with limit and before', async () => {
    await seed(5);
    const first = await request(app).get('/api/v2/posts?limit=2');
    expect(first.body.map((p: { caption: string }) => p.caption)).toEqual(['post 4', 'post 3']);
    const next = await request(app).get(`/api/v2/posts?limit=2&before=${encodeURIComponent(first.body[1].createdAt)}`);
    expect(next.body.map((p: { caption: string }) => p.caption)).toEqual(['post 2', 'post 1']);
  });

  it.each(['limit=0', 'limit=51', 'limit=abc', 'before=yesterday'])('answers 400 for %s', async (query) => {
    expect((await request(app).get(`/api/v2/posts?${query}`)).status).toBe(400);
  });

  it('has the index the feed query uses: createdAt descending, then _id', async () => {
    const indexes = await Post.collection.indexes();
    expect(indexes.some((index) => JSON.stringify(index.key) === JSON.stringify({ createdAt: -1, _id: -1 }))).toBe(true);
  });
});

describe('POST /api/v2/avatar (Multer, magic bytes)', () => {
  const upload = (bytes: Buffer, mimeType: string, filename = 'me.png', field = 'avatar') =>
    request(app).post('/api/v2/avatar').set(as('token-alice')).attach(field, bytes, { filename, contentType: mimeType });

  it('stores a real PNG under the user name with the sniffed type', async () => {
    const res = await upload(PNG_BYTES, 'image/png');
    expect(res.status).toBe(201);
    expect(res.body.avatarUrl).toBe(`${CDN}/avatars/alice.png`);
    expect(storage.stored).toEqual([{ key: 'avatars/alice.png', contentType: 'image/png', size: PNG_BYTES.length }]);
  });

  it('refuses an executable renamed to .png and declared image/png (the bytes decide)', async () => {
    const res = await upload(EXE_BYTES, 'image/png', 'cute-cat.png');
    expect(res.status).toBe(400);
    expect(storage.stored).toHaveLength(0);
  });

  it('refuses a JPEG declared as PNG (the declaration must match the bytes)', async () => {
    expect((await upload(JPEG_BYTES, 'image/png')).status).toBe(400);
  });

  it('refuses a declared type that is not an allowed image, before reading it', async () => {
    expect((await upload(PNG_BYTES, 'image/svg+xml', 'x.svg')).status).toBe(400);
    expect((await upload(PNG_BYTES, 'text/html', 'x.html')).status).toBe(400);
  });

  it('refuses a request that carries anything besides the one file', async () => {
    const res = await request(app).post('/api/v2/avatar').set(as('token-alice')).field('note', 'x').attach('avatar', PNG_BYTES, { filename: 'a.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(storage.stored).toEqual([]);
  });

  it('drops a type that is not on the list before looking at the bytes', async () => {
    const res = await request(app).post('/api/v2/avatar').set(as('token-alice')).attach('avatar', PNG_BYTES, { filename: 'a.gif', contentType: 'image/gif' });
    expect(res.status).toBe(400);
    // "send one image", not "not the image it claims to be": Multer never kept the file
    expect(res.body.error).toMatch(/^Send one image/);
  });

  it('answers 413 for a file over 5 MB', async () => {
    const big = Buffer.concat([PNG_BYTES, Buffer.alloc(MAX_UPLOAD_BYTES)]);
    expect((await upload(big, 'image/png')).status).toBe(413);
    expect(storage.stored).toHaveLength(0);
  });

  it('answers 400 for no file, a file in another field, and two files', async () => {
    expect((await request(app).post('/api/v2/avatar').set(as('token-alice'))).status).toBe(400);
    expect((await upload(PNG_BYTES, 'image/png', 'me.png', 'photo')).status).toBe(400);
    const two = await request(app).post('/api/v2/avatar').set(as('token-alice')).attach('avatar', PNG_BYTES, { filename: 'a.png', contentType: 'image/png' }).attach('avatar', PNG_BYTES, { filename: 'b.png', contentType: 'image/png' });
    expect(two.status).toBe(400);
  });
});

describe('errors, CORS and headers', () => {
  it('answers 400 for a body that is not JSON and 413 for one over 16 kB', async () => {
    expect((await request(app).post('/api/v2/media/sign').set(as('token-alice')).set('Content-Type', 'application/json').send('{"size":')).status).toBe(400);
    expect((await sign({ mimeType: 'image/png', size: 10, pad: 'x'.repeat(20_000) })).status).toBe(413);
  });

  it('answers 404 with JSON for an unknown route', async () => {
    const res = await request(app).get('/api/v1/posts');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
  });

  it('sends no stack trace and no database message when the database fails, but logs it', async () => {
    const broken = createApp({
      Post: { find: () => { throw new Error('connect ECONNREFUSED 10.0.0.5:27017'); } } as unknown as typeof Post,
      verifyIdToken: fakeVerifyIdToken,
      storage,
      clientOrigin: ORIGIN,
      log,
    });
    const res = await request(broken).get('/api/v2/posts');
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|10\.0\.0\.5|\bat \w/);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('ECONNREFUSED'));
  });

  it('allows one browser origin, and only that one', async () => {
    const ok = await request(app).get('/api/v2/posts').set('Origin', ORIGIN);
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN);
    const other = await request(app).get('/api/v2/posts').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBe(ORIGIN);
  });

  it('answers the preflight with Authorization allowed', async () => {
    const res = await request(app).options('/api/v2/media/sign').set('Origin', ORIGIN).set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-headers']).toMatch(/Authorization/);
  });

  it('does not announce Express and tells browsers not to sniff types', async () => {
    const res = await request(app).get('/api/v2/posts');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
