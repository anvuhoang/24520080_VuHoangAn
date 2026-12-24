// Homework/Hw_4/api/tests/cloudinary.test.ts — the signature against the examples of the Cloudinary documentation, the three HTTP
// calls against a double that checks credentials and signatures, and the settings.
import { describe, expect, it } from 'vitest';
import { createCloudinaryMedia, signParams } from '../src/cloudinary.ts';
import { readConfig } from '../src/config.ts';
import { CLOUD, PNG_BYTES, fakeCloudinary } from './helpers.ts';

describe('signParams (the documented examples)', () => {
  it('signs a timestamp alone: "timestamp=1315060510abcd"', () => {
    expect(signParams({ timestamp: 1315060510 }, 'abcd')).toBe('a21ad0f63beb4de2e5575204b79ab90bffb02c10');
  });

  it('sorts the fields by name before it signs, whatever order they come in', () => {
    const expected = 'bfd09f95f331f558cbd1320e67aa8d488770583e';
    const eager = 'w_400,h_300,c_pad|w_260,h_200,c_crop';
    expect(signParams({ eager, public_id: 'sample_image', timestamp: 1315060510 }, 'abcd')).toBe(expected);
    expect(signParams({ timestamp: 1315060510, public_id: 'sample_image', eager }, 'abcd')).toBe(expected);
  });

  it('leaves out file, cloud_name, resource_type, api_key and signature, as the documentation says', () => {
    const plain = signParams({ timestamp: 1315060510 }, 'abcd');
    const withExcluded = signParams({ timestamp: 1315060510, file: 'x', cloud_name: 'demo', resource_type: 'image', api_key: '1234', signature: 'old' }, 'abcd');
    expect(withExcluded).toBe(plain);
  });

  it('depends on the secret and on every signed value', () => {
    const base = signParams({ public_id: 'a', timestamp: 1 }, 'abcd');
    expect(signParams({ public_id: 'a', timestamp: 1 }, 'abce')).not.toBe(base);
    expect(signParams({ public_id: 'b', timestamp: 1 }, 'abcd')).not.toBe(base);
    expect(signParams({ public_id: 'a', timestamp: 2 }, 'abcd')).not.toBe(base);
  });
});

describe('sign', () => {
  it('uses the clock in whole seconds and signs one hour', () => {
    const { media } = fakeCloudinary(() => 1_315_060_510_999);
    const signed = media.sign('evidence/alice/x');
    expect(signed.timestamp).toBe(1_315_060_510);
    expect(signed.ttl).toBe(3600);
  });
});

describe('getAsset, remove, uploadImage', () => {
  it('looks up what Cloudinary holds, with the Basic credentials in a header and not in the URL', async () => {
    const cloud = fakeCloudinary();
    cloud.assets.set('evidence/alice/x', { bytes: 123, format: 'png' });
    const asset = await cloud.media.getAsset('evidence/alice/x');
    expect(asset).toEqual({ publicId: 'evidence/alice/x', bytes: 123, format: 'png', secureUrl: 'https://res.cloudinary.test/demo/image/upload/evidence/alice/x.png' });
    const call = cloud.calls[0]!;
    expect(call.authorization).toBe(`Basic ${Buffer.from(`${CLOUD.apiKey}:${CLOUD.apiSecret}`).toString('base64')}`);
    expect(call.url).not.toContain(CLOUD.apiSecret);
  });

  it('answers null for a file that is not there, and throws for any other failure', async () => {
    const cloud = fakeCloudinary();
    expect(await cloud.media.getAsset('evidence/alice/missing')).toBeNull();
    const wrongSecret = createCloudinaryMedia({ ...CLOUD, apiSecret: 'wrong' }, undefined, cloud.fetch);
    await expect(wrongSecret.getAsset('evidence/alice/x')).rejects.toThrow(/401/);
  });

  it('refuses an answer it does not understand instead of trusting it', async () => {
    const odd = createCloudinaryMedia(CLOUD, undefined, (async () => new Response(JSON.stringify({ public_id: 'x', bytes: 'big' }), { status: 200 })) as typeof fetch);
    await expect(odd.getAsset('x')).rejects.toThrow(/does not understand/);
  });

  it('deletes a file by public id', async () => {
    const cloud = fakeCloudinary();
    cloud.assets.set('evidence/alice/x', { bytes: 1, format: 'png' });
    await cloud.media.remove('evidence/alice/x');
    expect(cloud.assets.size).toBe(0);
  });

  it('throws when Cloudinary refuses the delete', async () => {
    const cloud = fakeCloudinary();
    await expect(createCloudinaryMedia({ ...CLOUD, apiSecret: 'wrong' }, undefined, cloud.fetch).remove('x')).rejects.toThrow(/401/);
  });

  it('uploads an avatar with a signature that the double accepts, and returns the secure URL', async () => {
    const cloud = fakeCloudinary();
    const url = await cloud.media.uploadImage({ publicId: 'avatars/alice', body: PNG_BYTES, contentType: 'image/png' });
    expect(url).toBe('https://res.cloudinary.test/demo/image/upload/avatars/alice.png');
    expect(cloud.assets.get('avatars/alice')?.bytes).toBe(PNG_BYTES.length);
  });

  it('throws when the upload is refused (wrong secret: the signature does not match)', async () => {
    const cloud = fakeCloudinary();
    const wrong = createCloudinaryMedia({ ...CLOUD, apiSecret: 'wrong' }, undefined, cloud.fetch);
    await expect(wrong.uploadImage({ publicId: 'avatars/alice', body: PNG_BYTES, contentType: 'image/png' })).rejects.toThrow(/401/);
    expect(cloud.assets.size).toBe(0);
  });
});

describe('readConfig (Cloudinary and the rest)', () => {
  const base = { MONGODB_URI: 'mongodb://localhost/x' };

  it('is off when nothing about Cloudinary is set', () => {
    expect(readConfig(base).media).toBeUndefined();
  });

  it('reads the three parts', () => {
    expect(readConfig({ ...base, CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: '1', CLOUDINARY_API_SECRET: 's' }).media).toEqual({
      cloudName: 'demo',
      apiKey: '1',
      apiSecret: 's',
      apiBase: 'https://api.cloudinary.com',
    });
  });

  it('reads the one-line CLOUDINARY_URL of the Cloudinary console', () => {
    expect(readConfig({ ...base, CLOUDINARY_URL: 'cloudinary://123456:abc_DEF-1@my-cloud' }).media).toMatchObject({ apiKey: '123456', apiSecret: 'abc_DEF-1', cloudName: 'my-cloud' });
  });

  it('refuses a half configuration and names the missing part, without printing a value', () => {
    expect(() => readConfig({ ...base, CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: '1' })).toThrow(/half configured/);
  });

  it('refuses a malformed CLOUDINARY_URL without printing it (it holds the secret)', () => {
    let message = '';
    try {
      readConfig({ ...base, CLOUDINARY_URL: 'cloudinary://key-secret-without-colon@cloud' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/CLOUDINARY_URL must look like/);
    expect(message).not.toContain('key-secret-without-colon');
  });

  it('wants https for the API in production', () => {
    const env = { ...base, NODE_ENV: 'production', CLIENT_ORIGIN: 'https://x.example', FIREBASE_PROJECT_ID: 'p', CLOUDINARY_URL: 'cloudinary://1:s@demo' };
    expect(readConfig(env).media?.apiBase).toBe('https://api.cloudinary.com');
    expect(() => readConfig({ ...env, CLOUDINARY_API_BASE: 'http://api.example' })).toThrow(/https in production/);
  });

  it('still refuses to start without MONGODB_URI, and says how to fix it', () => {
    expect(() => readConfig({})).toThrow(/MONGODB_URI is missing/);
  });

  it('wants the production settings: the browser origin and the Firebase project', () => {
    expect(() => readConfig({ ...base, NODE_ENV: 'production' })).toThrow(/CLIENT_ORIGIN/);
    expect(() => readConfig({ ...base, NODE_ENV: 'production', CLIENT_ORIGIN: 'https://x.example' })).toThrow(/FIREBASE_PROJECT_ID/);
  });

  it('refuses a half configured Pusher', () => {
    expect(() => readConfig({ ...base, PUSHER_APP_ID: '1' })).toThrow(/Pusher is half configured/);
  });
});
