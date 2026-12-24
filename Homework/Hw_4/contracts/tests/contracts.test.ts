// Homework/Hw_4/contracts/tests/contracts.test.ts — the shared schemas and helpers, with their borders.
import { describe, expect, it } from 'vitest';
import { credentialErrors } from '../src/auth.ts';
import { MAX_UPLOAD_BYTES, SIGNATURE_TTL_SECONDS, SignRequestSchema, ownsPublicId, sniffImageType } from '../src/media.ts';
import { CreatePostSchema, PostSchema, mergePosts, type Post } from '../src/post.ts';

const post = (id: number, createdAt: string, caption = `post ${id}`): Post => ({
  _id: id.toString(16).padStart(24, '0'),
  authorUid: 'uid-1',
  username: 'Himass',
  caption,
  mediaUrl: 'https://cdn.example.com/evidence/uid-1/a.png',
  createdAt,
});

describe('PostSchema', () => {
  it('accepts a post as the API sends it', () => {
    expect(PostSchema.safeParse(post(1, '2026-12-11T10:00:00.000Z')).success).toBe(true);
  });

  it.each([
    ['an _id that is not an ObjectId', { _id: 'abc' }],
    ['an empty caption', { caption: '' }],
    ['a caption over 500 characters', { caption: 'x'.repeat(501) }],
    ['a media URL with javascript:', { mediaUrl: 'javascript:alert(1)' }],
    ['a media URL with data:', { mediaUrl: 'data:image/png;base64,AAAA' }],
    ['a date that is not ISO 8601', { createdAt: '11/12/2026' }],
  ])('refuses %s', (_label, change) => {
    expect(PostSchema.safeParse({ ...post(1, '2026-12-11T10:00:00.000Z'), ...change }).success).toBe(false);
  });

  it('drops unknown keys instead of passing them on', () => {
    const parsed = PostSchema.parse({ ...post(1, '2026-12-11T10:00:00.000Z'), isAdmin: true, __v: 0 });
    expect(parsed).not.toHaveProperty('isAdmin');
    expect(parsed).not.toHaveProperty('__v');
  });
});

describe('CreatePostSchema', () => {
  it('trims the caption', () => {
    expect(CreatePostSchema.parse({ caption: '  hi  ', publicId: 'evidence/u/a' }).caption).toBe('hi');
  });

  it('refuses a body that tries to set the author, the id or the time (strict)', () => {
    for (const extra of [{ authorUid: 'someone-else' }, { _id: 'f'.repeat(24) }, { createdAt: '2000-01-01T00:00:00Z' }]) {
      expect(CreatePostSchema.safeParse({ caption: 'hi', publicId: 'evidence/u/a', ...extra }).success).toBe(false);
    }
  });

  it('refuses a caption that is only spaces', () => {
    expect(CreatePostSchema.safeParse({ caption: '   ', publicId: 'evidence/u/a' }).success).toBe(false);
  });
});

describe('mergePosts (delta feed)', () => {
  const a = post(1, '2026-12-11T10:00:00.000Z');
  const b = post(2, '2026-12-11T11:00:00.000Z');
  const c = post(3, '2026-12-11T12:00:00.000Z');

  it('puts the newest first', () => {
    expect(mergePosts([a], [c, b]).map((p) => p._id)).toEqual([c._id, b._id, a._id]);
  });

  it('keeps one card per _id: an event for a post that is already there adds nothing', () => {
    expect(mergePosts([b, a], [b])).toHaveLength(2);
    expect(mergePosts([b, a], [a, a, b])).toHaveLength(2);
  });

  it('the newer copy of the same post wins (an edited caption)', () => {
    const edited = { ...a, caption: 'edited' };
    expect(mergePosts([a], [edited])[0]?.caption).toBe('edited');
  });

  it('orders posts with the same time by id, so the order never flickers', () => {
    const x = post(10, '2026-12-11T10:00:00.000Z');
    const y = post(11, '2026-12-11T10:00:00.000Z');
    expect(mergePosts([x], [y]).map((p) => p._id)).toEqual([y._id, x._id]);
    expect(mergePosts([y], [x]).map((p) => p._id)).toEqual([y._id, x._id]);
  });

  it('does not change its inputs', () => {
    const current = [a];
    mergePosts(current, [b]);
    expect(current).toEqual([a]);
  });
});

describe('SignRequestSchema', () => {
  it('accepts the three image types up to exactly 5 MB', () => {
    for (const mimeType of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(SignRequestSchema.safeParse({ mimeType, size: MAX_UPLOAD_BYTES }).success).toBe(true);
    }
  });

  it.each([
    ['one byte over 5 MB', { mimeType: 'image/png', size: MAX_UPLOAD_BYTES + 1 }],
    ['a GIF', { mimeType: 'image/gif', size: 10 }],
    ['an SVG (it can carry script)', { mimeType: 'image/svg+xml', size: 10 }],
    ['an executable', { mimeType: 'application/x-msdownload', size: 10 }],
    ['size 0', { mimeType: 'image/png', size: 0 }],
    ['a negative size', { mimeType: 'image/png', size: -1 }],
    ['a fractional size', { mimeType: 'image/png', size: 10.5 }],
    ['a size sent as text', { mimeType: 'image/png', size: '10' }],
    ['an extra key (bucket)', { mimeType: 'image/png', size: 10, bucket: 'other' }],
  ])('refuses %s', (_label, body) => {
    expect(SignRequestSchema.safeParse(body).success).toBe(false);
  });

  it('signs for exactly one hour, the longest Cloudinary accepts (slide 30: ttl 3600)', () => {
    expect(SIGNATURE_TTL_SECONDS).toBe(3600);
  });
});

describe('ownsPublicId', () => {
  it('accepts a name of 64 characters and refuses 65', () => {
    expect(ownsPublicId('u', `evidence/u/${'a'.repeat(64)}`)).toBe(true);
    expect(ownsPublicId('u', `evidence/u/${'a'.repeat(65)}`)).toBe(false);
  });
  it('accepts a file in the folder of the user', () => {
    expect(ownsPublicId('uid-1', 'evidence/uid-1/3f2a_B-9')).toBe(true);
  });

  it.each([
    ['another user', 'evidence/uid-2/abc'],
    ['a user whose uid starts the same', 'evidence/uid-10/abc'],
    ['a deeper path', 'evidence/uid-1/a/b'],
    ['the folder itself', 'evidence/uid-1/'],
    ['no folder', 'abc'],
    ['a path walk', 'evidence/uid-1/../uid-2/abc'],
    ['a name with a dot', 'evidence/uid-1/a.png'],
  ])('refuses %s', (_label, publicId) => {
    expect(ownsPublicId('uid-1', publicId)).toBe(false);
  });
});

describe('sniffImageType (magic bytes)', () => {
  const bytes = (...values: number[]) => new Uint8Array(values);
  it('recognizes JPEG, PNG and WebP by their first bytes', () => {
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImageType(new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0)))))).toBe('image/webp');
  });

  it('rejects an executable, a PDF, HTML, an SVG and a GIF, whatever the file is called', () => {
    expect(sniffImageType(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull(); // "MZ": a Windows executable
    expect(sniffImageType(new TextEncoder().encode('%PDF-1.7'))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode('<html><script>'))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode('<svg xmlns='))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode('GIF89a'))).toBeNull();
  });

  it('rejects a file too short to tell, and a RIFF file that is not WebP (a WAV)', () => {
    expect(sniffImageType(bytes(0xff, 0xd8))).toBeNull();
    expect(sniffImageType(new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WAVE'].map((c) => c.charCodeAt(0)))))).toBeNull();
  });
});

describe('credentialErrors', () => {
  it('is empty for a valid email and password', () => {
    expect(credentialErrors({ email: 'a@b.co', password: 'example-8' })).toEqual({});
  });
  it('names each wrong field once', () => {
    expect(credentialErrors({ email: 'nope', password: 'short' })).toEqual({
      email: 'Enter a valid email address.',
      password: 'Password must have at least 8 characters.',
    });
  });
});
