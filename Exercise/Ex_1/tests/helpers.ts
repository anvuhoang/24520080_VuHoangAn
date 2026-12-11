// Exercise/Ex_1/tests/helpers.ts — fakes for the outside services. MongoDB is never faked: the tests start a real one in memory.
import type { AuthUser, VerifyIdToken } from '../src/auth.ts';
import type { Publisher } from '../src/realtime.ts';
import type { Storage } from '../src/storage.ts';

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

export const CDN = 'https://cdn.test';

export interface FakeStorage extends Storage {
  signed: Array<{ key: string; contentType: string; contentLength: number; expiresIn: number }>;
  stored: Array<{ key: string; contentType: string; size: number }>;
  uploaded: Set<string>;
}

export function fakeStorage(): FakeStorage {
  const signed: FakeStorage['signed'] = [];
  const stored: FakeStorage['stored'] = [];
  const uploaded = new Set<string>();
  return {
    publicBaseUrl: CDN,
    signed,
    stored,
    uploaded,
    async signPut(input) {
      signed.push(input);
      return { uploadUrl: `https://upload.test/${input.key}?X-Amz-Signature=fake`, publicUrl: `${CDN}/${input.key}`, requiredHeaders: { 'Content-Type': input.contentType } };
    },
    async exists(key) {
      return uploaded.has(key);
    },
    async putObject({ key, body, contentType }) {
      stored.push({ key, contentType, size: body.byteLength });
      return `${CDN}/${key}`;
    },
  };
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
