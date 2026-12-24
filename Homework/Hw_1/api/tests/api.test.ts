// Homework/Hw_1/api/tests/api.test.ts — the API against a real MongoDB (mongodb-memory-server) through Mongoose 8.
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_UPLOAD_BYTES } from '@hw1/contracts/media';
import { createApp } from '../src/app.ts';
import { Post } from '../src/models.ts';
import { signParams } from '../src/cloudinary.ts';
import { CDN, CLOUD, EXE_BYTES, JPEG_BYTES, PNG_BYTES, fakeCloudinary, fakeVerifyIdToken, recordingPublisher, type FakeCloudinary } from './helpers.ts';

const ORIGIN = 'http://localhost:5173';
let mongod: MongoMemoryServer;
let cloud: FakeCloudinary;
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
  cloud = fakeCloudinary();
  publisher = recordingPublisher();
  log = vi.fn<(message: string) => void>();
  app = createApp({ Post, verifyIdToken: fakeVerifyIdToken, media: cloud.media, publisher, clientOrigin: ORIGIN, log });
});

const as = (token: string) => ({ Authorization: `Bearer ${token}` });
const sign = (body: unknown, token = 'token-alice') => request(app).post('/api/v2/media/sign').set(as(token)).send(body as object);

// Sign, "upload" to the fake Cloudinary the way the browser does (the same fields, so a wrong signature would be refused), and
// return the public id
async function uploaded(token = 'token-alice', file: Buffer = PNG_BYTES, type = 'image/png') {
  const res = await sign({ mimeType: type, size: file.length }, token);
  const form = new FormData();
  form.set('api_key', res.body.apiKey);
  form.set('timestamp', String(res.body.timestamp));
  form.set('signature', res.body.signature);
  form.set('public_id', res.body.publicId);
  form.set('allowed_formats', res.body.allowedFormats);
  form.set('file', new Blob([file], { type }));
  const answer = await cloud.fetch(res.body.uploadUrl, { method: 'POST', body: form });
  expect(answer.status).toBe(200);
  return res.body.publicId as string;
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
      ['/api/v2/posts', { caption: 'x', publicId: 'evidence/alice/a' }],
      ['/api/v2/avatar', {}],
    ] as const) {
      const res = await request(app).post(path).set(headers).send(body);
      expect(res.status, path).toBe(401);
      expect(res.headers['www-authenticate'], path).toMatch(/^Bearer/);
    }
    expect(cloud.calls).toHaveLength(0);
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
  it('signs for one hour an upload into the user own folder, with a random name', async () => {
    const res = await sign({ mimeType: 'image/png', size: 2048 });
    expect(res.status).toBe(200);
    expect(res.body.publicId).toMatch(/^evidence\/alice\/[0-9a-f-]{36}$/);
    expect(res.body.ttl).toBe(3600);
    expect(res.body.cloudName).toBe(CLOUD.cloudName);
    expect(res.body.apiKey).toBe(CLOUD.apiKey);
    expect(res.body.allowedFormats).toBe('jpg,png,webp');
    expect(res.body.uploadUrl).toBe(`${CLOUD.apiBase}/v1_1/${CLOUD.cloudName}/image/upload`);
    expect(res.body.timestamp).toBe(Math.floor(Date.UTC(2026, 11, 11, 10, 0, 0) / 1000));
  });

  it('signs the public id, the allowed formats and the time with the API secret, and never sends the secret', async () => {
    const res = await sign({ mimeType: 'image/png', size: 2048 });
    const expected = signParams({ allowed_formats: 'jpg,png,webp', public_id: res.body.publicId, timestamp: res.body.timestamp }, CLOUD.apiSecret);
    expect(res.body.signature).toBe(expected);
    expect(JSON.stringify(res.body)).not.toContain(CLOUD.apiSecret);
  });

  it('gives a different name to two uploads at once (no overwrite)', async () => {
    const [a, b] = await Promise.all([sign({ mimeType: 'image/jpeg', size: 10 }), sign({ mimeType: 'image/jpeg', size: 10 })]);
    expect(a.body.publicId).not.toBe(b.body.publicId);
  });

  it('keeps users apart: the folder is the uid of the token, whatever the body says', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 }, 'token-bob');
    expect(res.body.publicId.startsWith('evidence/bob/')).toBe(true);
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
    ['a chosen public id', { mimeType: 'image/png', size: 10, publicId: 'evidence/bob/x' }],
    ['an empty body', {}],
  ])('answers 400 with the issues for %s', async (_label, body) => {
    const res = await sign(body);
    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.issues)).toBe(true);
  });

  it('answers 503 when the server has no Cloudinary configured', async () => {
    const bare = createApp({ Post, verifyIdToken: fakeVerifyIdToken, media: undefined, clientOrigin: ORIGIN });
    expect((await request(bare).post('/api/v2/media/sign').set(as('token-alice')).send({ mimeType: 'image/png', size: 1 })).status).toBe(503);
  });

  it('is a real signature: the fake Cloudinary refuses an upload that changes the public id', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 });
    const form = new FormData();
    form.set('api_key', res.body.apiKey);
    form.set('timestamp', String(res.body.timestamp));
    form.set('signature', res.body.signature);
    form.set('public_id', 'evidence/bob/stolen');
    form.set('allowed_formats', res.body.allowedFormats);
    form.set('file', new Blob([PNG_BYTES], { type: 'image/png' }));
    expect((await cloud.fetch(res.body.uploadUrl, { method: 'POST', body: form })).status).toBe(401);
    expect(cloud.assets.size).toBe(0);
  });
});

describe('POST /api/v2/posts', () => {
  it('creates a post with the author from the token and the URL from Cloudinary, and publishes it once', async () => {
    const publicId = await uploaded();
    const res = await createPost({ caption: '  Round 14 replay  ', publicId });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ authorUid: 'alice', username: 'Alice', caption: 'Round 14 replay', mediaUrl: `${CDN}/${publicId}.png` });
    expect(Object.keys(res.body).sort()).toEqual(['_id', 'authorUid', 'caption', 'createdAt', 'mediaUrl', 'username']);
    expect(publisher.events).toEqual([{ channel: 'posts', event: 'inserted', data: res.body }]);
  });

  it('uses the email name when the token has no display name', async () => {
    const publicId = await uploaded('token-bob');
    expect((await createPost({ caption: 'hi', publicId }, 'token-bob')).body.username).toBe('bob');
  });

  it('refuses a body that tries to set the author, the date or a link (400) and stores nothing', async () => {
    const publicId = await uploaded();
    for (const extra of [{ authorUid: 'bob' }, { username: 'Admin' }, { createdAt: '2000-01-01T00:00:00Z' }, { _id: 'f'.repeat(24) }, { mediaUrl: 'https://evil.example/x.png' }]) {
      expect((await createPost({ caption: 'x', publicId, ...extra })).status).toBe(400);
    }
    expect(await Post.countDocuments()).toBe(0);
  });

  it.each([
    ['an upload of another user', 'evidence/bob/a'],
    ['a user whose uid starts the same', 'evidence/alice2/a'],
    ['a path that climbs out of the user folder', 'evidence/alice/../bob/a'],
    ['a deeper path', 'evidence/alice/a/b'],
    ['a file outside the evidence folder', 'avatars/alice'],
    ['a URL', 'https://evil.example/evidence/alice/a'],
  ])('refuses %s as a public id (400), even if such a file exists', async (_label, publicId) => {
    cloud.assets.set(publicId, { bytes: 10, format: 'png' });
    const res = await createPost({ caption: 'x', publicId });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/your own uploads/);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('refuses a name that was signed but never uploaded', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 });
    const refused = await createPost({ caption: 'x', publicId: res.body.publicId });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/not finished/);
  });

  it('measures the file Cloudinary really holds: over 5 MB is refused and deleted', async () => {
    const publicId = await uploaded();
    cloud.assets.set(publicId, { bytes: MAX_UPLOAD_BYTES + 1, format: 'png' });
    const res = await createPost({ caption: 'x', publicId });
    expect(res.status).toBe(400);
    expect(cloud.assets.has(publicId)).toBe(false);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('accepts a file of exactly 5 MB', async () => {
    const publicId = await uploaded();
    cloud.assets.set(publicId, { bytes: MAX_UPLOAD_BYTES, format: 'jpg' });
    expect((await createPost({ caption: 'x', publicId })).status).toBe(201);
  });

  it('refuses and deletes a file that is not one of the allowed formats', async () => {
    const publicId = await uploaded();
    cloud.assets.set(publicId, { bytes: 100, format: 'gif' });
    expect((await createPost({ caption: 'x', publicId })).status).toBe(400);
    expect(cloud.assets.has(publicId)).toBe(false);
  });

  it('still answers 400 when the delete of a refused file fails, and logs it', async () => {
    const publicId = await uploaded();
    cloud.assets.set(publicId, { bytes: MAX_UPLOAD_BYTES + 1, format: 'png' });
    const flaky = createApp({
      Post,
      verifyIdToken: fakeVerifyIdToken,
      media: { ...cloud.media, remove: async () => { throw new Error('Cloudinary delete failed (500).'); } },
      clientOrigin: ORIGIN,
      log,
    });
    expect((await request(flaky).post('/api/v2/posts').set(as('token-alice')).send({ caption: 'x', publicId })).status).toBe(400);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('delete failed'));
  });

  it('publishes one file once: the same upload cannot become two posts (409)', async () => {
    const publicId = await uploaded();
    expect((await createPost({ caption: 'one', publicId })).status).toBe(201);
    const again = await createPost({ caption: 'two', publicId });
    expect(again.status).toBe(409);
    expect(await Post.countDocuments()).toBe(1);
  });

  it('answers 500 without details when Cloudinary is down, and stores nothing', async () => {
    const down = createApp({
      Post,
      verifyIdToken: fakeVerifyIdToken,
      media: { ...cloud.media, getAsset: async () => { throw new Error('Cloudinary look-up failed (503).'); } },
      clientOrigin: ORIGIN,
      log,
    });
    const res = await request(down).post('/api/v2/posts').set(as('token-alice')).send({ caption: 'x', publicId: 'evidence/alice/a' });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/Cloudinary/);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('cuts a display name from the token to the 60 characters a username may have', async () => {
    const res = await createPost({ caption: 'x', publicId: await uploaded('token-long') }, 'token-long');
    expect(res.status).toBe(201);
    expect(res.body.username).toHaveLength(60);
  });

  it.each([
    ['no caption', { publicId: 'evidence/alice/a' }],
    ['a caption of spaces', { caption: '   ', publicId: 'evidence/alice/a' }],
    ['a caption over 500 characters', { caption: 'x'.repeat(501), publicId: 'evidence/alice/a' }],
    ['no public id', { caption: 'x' }],
  ])('answers 400 for %s', async (_label, body) => {
    expect((await createPost(body)).status).toBe(400);
  });

  it('answers 503 without Cloudinary', async () => {
    const bare = createApp({ Post, verifyIdToken: fakeVerifyIdToken, media: undefined, clientOrigin: ORIGIN });
    expect((await request(bare).post('/api/v2/posts').set(as('token-alice')).send({ caption: 'x', publicId: 'evidence/alice/a' })).status).toBe(503);
  });

  it('still answers 201 when the real-time event fails, and logs it', async () => {
    const failing = createApp({ Post, verifyIdToken: fakeVerifyIdToken, media: cloud.media, clientOrigin: ORIGIN, log, publisher: { publish: async () => { throw new Error('Pusher 503'); } } });
    const publicId = await uploaded();
    expect((await request(failing).post('/api/v2/posts').set(as('token-alice')).send({ caption: 'x', publicId })).status).toBe(201);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Pusher 503'));
    expect(await Post.countDocuments()).toBe(1);
  });
});

describe('GET /api/v2/posts', () => {
  async function seed(n: number) {
    for (let i = 0; i < n; i++) {
      await Post.create({ authorUid: 'alice', username: 'Alice', caption: `post ${i}`, mediaUrl: `${CDN}/evidence/alice/${i}.png`, publicId: `evidence/alice/${i}`, createdAt: new Date(Date.UTC(2026, 11, 11, 10, i)) });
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
      ids.map((id) => ({ _id: new mongoose.Types.ObjectId(id), authorUid: 'alice', username: 'Alice', caption: id, mediaUrl: `${CDN}/a.png`, publicId: `evidence/alice/${id}`, createdAt }))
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
    expect(cloud.assets.get('avatars/alice')).toEqual({ bytes: PNG_BYTES.length, format: 'png' });
  });

  it('refuses an executable renamed to .png and declared image/png (the bytes decide)', async () => {
    const res = await upload(EXE_BYTES, 'image/png', 'cute-cat.png');
    expect(res.status).toBe(400);
    expect(cloud.assets.size).toBe(0);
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
    expect(cloud.assets.size).toBe(0);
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
    expect(cloud.assets.size).toBe(0);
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
      media: cloud.media,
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
