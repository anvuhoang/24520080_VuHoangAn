// apps/api/tests/helpers.ts — fakes for the outside services. MongoDB is never faked: the tests start a real one in memory.
import type { AuthUser, VerifyIdToken } from '../src/auth.ts';
import type { Publisher } from '../src/realtime.ts';
import { createCloudinaryMedia, signParams, type Media } from '../src/cloudinary.ts';

export const USERS: Record<string, AuthUser> = {
  'token-alice': { uid: 'alice', name: 'Alice', email: 'alice@example.com' },
  'token-bob': { uid: 'bob', name: undefined, email: 'bob@example.com' },
  'token-unsafe': { uid: '../etc', name: 'X', email: undefined },
  'token-long': { uid: 'long', name: 'n'.repeat(90), email: undefined },
};

// Like firebase-admin: a known token gives its user, anything else is rejected.
export const fakeVerifyIdToken: VerifyIdToken = async (token) => {
  const user = USERS[token];
  if (!user) throw new Error('Firebase ID token has expired.');
  return user;
};

export const CLOUD = { cloudName: 'demo', apiKey: '1234', apiSecret: 'abcd', apiBase: 'https://api.cloudinary.test' };
export const CDN = 'https://res.cloudinary.test/demo/image/upload';
export const VIDEO_CDN = 'https://res.cloudinary.test/demo/video/upload';

export interface StoredAsset {
  bytes: number;
  format: string;
}

export interface FakeCloudinary {
  media: Media;
  // the endpoint the browser posts the file to (the real one is on the internet)
  fetch: typeof fetch;
  // what Cloudinary "holds": public id -> size and format
  assets: Map<string, StoredAsset>;
  calls: Array<{ method: string; url: string; authorization: string | null }>;
}

// A Cloudinary that answers like the real Admin API and upload endpoint, behind the real createCloudinaryMedia code.
// It is not "permissive": a request without the right Basic credentials is refused, and so is an upload with a wrong signature.
export function fakeCloudinary(now: () => number = () => Date.UTC(2026, 11, 11, 10, 0, 0)): FakeCloudinary {
  const assets = new Map<string, StoredAsset>();
  const calls: FakeCloudinary['calls'] = [];
  const expected = `Basic ${Buffer.from(`${CLOUD.apiKey}:${CLOUD.apiSecret}`).toString('base64')}`;
  const prefix = `${CLOUD.apiBase}/v1_1/${CLOUD.cloudName}`;

  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const authorization = new Headers(init?.headers).get('authorization');
    calls.push({ method, url, authorization });
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (!url.startsWith(prefix)) return json(404, {});

    const uploadKind = method === 'POST' ? (url === `${prefix}/image/upload` ? 'image' : url === `${prefix}/video/upload` ? 'video' : null) : null;
    if (uploadKind) {
      const form = init?.body as FormData;
      const fields: Record<string, string> = {};
      for (const [name, value] of form.entries()) if (typeof value === 'string') fields[name] = value;
      const { signature, api_key: apiKey, ...signed } = fields;
      if (apiKey !== CLOUD.apiKey || signature !== signParams(signed, CLOUD.apiSecret)) return json(401, { error: { message: 'Invalid Signature' } });
      const file = form.get('file') as Blob;
      const format = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' } as Record<string, string>)[file.type] ?? 'bin';
      const cdn = uploadKind === 'video' ? VIDEO_CDN : CDN;
      assets.set(fields['public_id'] as string, { bytes: file.size, format });
      return json(200, { public_id: fields['public_id'], secure_url: `${cdn}/${fields['public_id']}.${format}`, bytes: file.size, format });
    }

    if (authorization !== expected) return json(401, { error: { message: 'Invalid credentials' } });

    for (const kind of ['image', 'video'] as const) {
      const lookup = `${prefix}/resources/${kind}/upload/`;
      if (method === 'GET' && url.startsWith(lookup)) {
        const publicId = url.slice(lookup.length).split('/').map(decodeURIComponent).join('/');
        const asset = assets.get(publicId);
        if (!asset) return json(404, { error: { message: 'Resource not found' } });
        return json(200, { public_id: publicId, bytes: asset.bytes, format: asset.format, secure_url: `${kind === 'video' ? VIDEO_CDN : CDN}/${publicId}.${asset.format}` });
      }
    }
    if (method === 'DELETE' && (url === `${prefix}/resources/image/upload` || url === `${prefix}/resources/video/upload`)) {
      const publicId = new URLSearchParams(String(init?.body)).get('public_ids[]') ?? '';
      assets.delete(publicId);
      return json(200, { deleted: { [publicId]: 'deleted' }, partial: false });
    }
    return json(404, {});
  }) as typeof fetch;

  return { media: createCloudinaryMedia(CLOUD, now, fetchImpl), fetch: fetchImpl, assets, calls };
}

export function recordingPublisher(): Publisher & { events: Array<{ channel: string; event: string; data: unknown }> } {
  const events: Array<{ channel: string; event: string; data: unknown }> = [];
  return {
    events,
    async publish(channel, event, data) {
      events.push({ channel, event, data });
    },
  };
}

// Small real images (their first bytes are what the magic-byte check reads)
export const PNG_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a2b1f5ca0000000049454e44ae426082', 'hex');
export const JPEG_BYTES = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');
export const EXE_BYTES = Buffer.concat([Buffer.from('4d5a90000300000004000000ffff0000', 'hex'), Buffer.alloc(64)]);
