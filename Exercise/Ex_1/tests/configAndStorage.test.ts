// Exercise/Ex_1/tests/configAndStorage.test.ts — the settings, and the real S3 presigner (signing is local: no network needed).
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEV_CLIENT_ORIGIN, readConfig } from '../src/config.ts';
import { createS3Storage } from '../src/storage.ts';

const STORAGE = { S3_BUCKET: 'evidence', S3_ACCESS_KEY_ID: 'AKID', S3_SECRET_ACCESS_KEY: 'SECRET', CDN_BASE_URL: 'https://cdn.example.com/' };

describe('readConfig', () => {
  it('refuses to start without MONGODB_URI', () => {
    expect(() => readConfig({})).toThrow(/MONGODB_URI is missing/);
  });

  it('runs locally with only the database: storage and realtime off, the dev origin, port 3006', () => {
    expect(readConfig({ MONGODB_URI: 'mongodb://x' })).toEqual({
      port: 3006,
      mongoUri: 'mongodb://x',
      clientOrigin: DEV_CLIENT_ORIGIN,
      firebaseProjectId: undefined,
      storage: undefined,
      pusher: undefined,
    });
  });

  it('reads storage and strips the trailing slash of the CDN', () => {
    const config = readConfig({ MONGODB_URI: 'mongodb://x', ...STORAGE, S3_ENDPOINT: 'https://acc.r2.cloudflarestorage.com' });
    expect(config.storage).toMatchObject({ bucket: 'evidence', region: 'auto', publicBaseUrl: 'https://cdn.example.com', endpoint: 'https://acc.r2.cloudflarestorage.com' });
  });

  it('refuses half a storage configuration (a typo in one name)', () => {
    expect(() => readConfig({ MONGODB_URI: 'mongodb://x', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'a' })).toThrow(/half configured/);
  });

  it('refuses half a Pusher configuration', () => {
    expect(() => readConfig({ MONGODB_URI: 'mongodb://x', PUSHER_KEY: 'k' })).toThrow(/Pusher is half configured/);
  });

  it('in production requires the client origin, the Firebase project and an https CDN', () => {
    expect(() => readConfig({ MONGODB_URI: 'mongodb://x', NODE_ENV: 'production' })).toThrow(/CLIENT_ORIGIN is missing[\s\S]*FIREBASE_PROJECT_ID is missing/);
    expect(() => readConfig({ MONGODB_URI: 'mongodb://x', NODE_ENV: 'production', CLIENT_ORIGIN: 'https://a.b', FIREBASE_PROJECT_ID: 'p', ...STORAGE, CDN_BASE_URL: 'http://cdn.example.com' })).toThrow(/https in production/);
  });

  it('treats an empty value as missing, not as an empty string', () => {
    expect(() => readConfig({ MONGODB_URI: '' })).toThrow(/MONGODB_URI is missing/);
    expect(readConfig({ MONGODB_URI: 'mongodb://x', S3_BUCKET: '', CLIENT_ORIGIN: '' }).storage).toBeUndefined();
  });
});

describe('createS3Storage().signPut (real AWS SDK presigner, signed locally)', () => {
  const storage = createS3Storage({ endpoint: 'https://acc.r2.cloudflarestorage.com', region: 'auto', bucket: 'evidence', accessKeyId: 'AKID', secretAccessKey: 'SECRET', forcePathStyle: true, publicBaseUrl: 'https://cdn.example.com' });

  it('signs a PUT that expires after the given seconds', async () => {
    const { uploadUrl, publicUrl } = await storage.signPut({ key: 'evidence/alice/a.png', contentType: 'image/png', contentLength: 1234, expiresIn: 120 });
    const url = new URL(uploadUrl);
    expect(url.pathname).toBe('/evidence/evidence/alice/a.png');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('120');
    expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(publicUrl).toBe('https://cdn.example.com/evidence/alice/a.png');
  });

  it('binds the content type AND the size into the signature (another type or size is refused by the storage)', async () => {
    const { uploadUrl } = await storage.signPut({ key: 'k', contentType: 'image/png', contentLength: 1234, expiresIn: 120 });
    expect(new URL(uploadUrl).searchParams.get('X-Amz-SignedHeaders')?.split(';').sort()).toEqual(['content-length', 'content-type', 'host']);
  });

  it('does not put the checksum of an empty body into the URL (the SDK default since 2025)', async () => {
    const { uploadUrl } = await storage.signPut({ key: 'k', contentType: 'image/png', contentLength: 1234, expiresIn: 120 });
    const params = [...new URL(uploadUrl).searchParams.keys()].map((key) => key.toLowerCase());
    expect(params.some((key) => key.includes('checksum'))).toBe(false);
  });

  it('never puts the secret key in the URL', async () => {
    const { uploadUrl } = await storage.signPut({ key: 'k', contentType: 'image/png', contentLength: 1, expiresIn: 120 });
    expect(uploadUrl).not.toContain('SECRET');
  });
});

// A tiny server that answers every HEAD with the status named in the key: enough to see how exists() reads an answer
describe('createS3Storage().exists', () => {
  const server = createServer((req, res) => res.writeHead(Number(/status-(\d{3})/.exec(req.url ?? '')?.[1] ?? 200)).end());
  let storage: ReturnType<typeof createS3Storage>;

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    storage = createS3Storage({ endpoint: `http://127.0.0.1:${port}`, region: 'auto', bucket: 'evidence', accessKeyId: 'AKID', secretAccessKey: 'SECRET', forcePathStyle: true, publicBaseUrl: 'https://cdn.example.com' });
  });
  afterAll(() => new Promise<void>((resolve) => void server.close(() => resolve())));

  it('is true for an object that is there and false for one that is not', async () => {
    await expect(storage.exists('status-200')).resolves.toBe(true);
    await expect(storage.exists('status-404')).resolves.toBe(false);
  });

  it('throws when the storage refuses to answer: a wrong key is not "the upload failed"', async () => {
    await expect(storage.exists('status-403')).rejects.toThrow();
  });
});
