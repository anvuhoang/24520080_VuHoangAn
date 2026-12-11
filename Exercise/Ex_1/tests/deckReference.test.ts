// Exercise/Ex_1/tests/deckReference.test.ts — the slide 25 signing route, copied as written, to show where it fails.
// Only the scaffolding is mine: a token middleware that sets req.user, express.json(), and fake AWS credentials.
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

beforeAll(() => {
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'AKIDEXAMPLE');
  vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'secret-example');
  vi.stubEnv('R2_BUCKET', 'evidence');
  vi.stubEnv('CDN_BASE_URL', 'https://cdn.example.com');
});
afterAll(() => {
  vi.unstubAllEnvs();
});

const verifyFirebaseToken = (req: Request, _res: Response, next: NextFunction) => {
  (req as Request & { user: { uid: string } }).user = { uid: 'alice' };
  next();
};

// --- slide 25, server/routes/media.ts, as written (the `(req as …)` cast is only for TypeScript) ---
function slideRouter() {
  const router = Router();
  const s3 = new S3Client({ region: 'auto' });
  const SignRequestSchema = z.object({
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    size: z.number().max(5 * 1024 * 1024),
  });
  router.post('/sign', verifyFirebaseToken, async (req: Request, res: Response) => {
    const { mimeType } = SignRequestSchema.parse(req.body);
    const key = `evidence/${(req as Request & { user: { uid: string } }).user.uid}/${Date.now()}.${mimeType.split('/')[1]}`;
    const command = new PutObjectCommand({ Bucket: process.env['R2_BUCKET'], Key: key, ContentType: mimeType });
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 120 });
    const publicUrl = `${process.env['CDN_BASE_URL']}/${key}`;
    res.json({ uploadUrl, publicUrl });
  });
  return router;
}
// -------------------------------------------------------------------------------------------------

const app = () => express().use(express.json()).use('/api/v2/media', slideRouter());
const sign = (body: object) => request(app()).post('/api/v2/media/sign').send(body);

describe('slide 25 POST /sign', () => {
  it('answers 500, not the 400 the sprint asks for, to an invalid type or an oversized file', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // Express prints the unhandled ZodError
    expect((await sign({ mimeType: 'image/gif', size: 10 })).status).toBe(500);
    expect((await sign({ mimeType: 'image/png', size: 6 * 1024 * 1024 })).status).toBe(500);
  });

  it('signs a negative and a fractional size (z.number() has no lower bound and no integer check)', async () => {
    expect((await sign({ mimeType: 'image/png', size: -1 })).status).toBe(200);
    expect((await sign({ mimeType: 'image/png', size: 1.5 })).status).toBe(200);
  });

  it('signs ONLY the host header: neither the content type nor the size is bound to the URL', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 });
    expect(new URL(res.body.uploadUrl).searchParams.get('X-Amz-SignedHeaders')).toBe('host');
  });

  it('puts the CRC32 of an EMPTY body into the URL (the SDK default since 2025)', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 });
    expect(new URL(res.body.uploadUrl).searchParams.get('x-amz-checksum-crc32')).toBe('AAAAAA==');
  });

  it('has no endpoint, so a Cloudflare R2 bucket is addressed at Amazon (a host that does not exist for region "auto")', async () => {
    const res = await sign({ mimeType: 'image/png', size: 10 });
    expect(new URL(res.body.uploadUrl).host).toBe('evidence.s3.auto.amazonaws.com');
  });

  it('gives two uploads in the same millisecond the same key: the second overwrites the first', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const [a, b] = await Promise.all([sign({ mimeType: 'image/png', size: 10 }), sign({ mimeType: 'image/png', size: 20 })]);
    expect(a.body.publicUrl).toBe(b.body.publicUrl);
  });
});
