// packages/contracts/tests/pulse.test.ts — reels, dossiers, events and the two media kinds.
import { describe, expect, it } from 'vitest';
import { PetitionUpdateSchema, SignPetitionResultSchema } from '../src/dossier.ts';
import { PULSE_EVENT_NAMES, parsePulseEvent } from '../src/events.ts';
import { MAX_VIDEO_BYTES, MAX_UPLOAD_BYTES, SignRequestSchema, ownsPublicId } from '../src/media.ts';
import { CreateReelSchema, MAX_TELEMETRY_POINTS, TelemetrySchema, sampleAt } from '../src/reel.ts';

const ID = 'a'.repeat(24);
const UUID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

describe('SignRequestSchema, two kinds of media', () => {
  it('an image is the default kind and keeps its 5 MB limit', () => {
    expect(SignRequestSchema.parse({ mimeType: 'image/png', size: 10 }).kind).toBe('image');
    expect(SignRequestSchema.safeParse({ mimeType: 'image/png', size: MAX_UPLOAD_BYTES }).success).toBe(true);
    expect(SignRequestSchema.safeParse({ mimeType: 'image/png', size: MAX_UPLOAD_BYTES + 1 }).success).toBe(false);
  });
  it('a video has its own types and its own 50 MB limit', () => {
    expect(SignRequestSchema.safeParse({ kind: 'video', mimeType: 'video/mp4', size: MAX_VIDEO_BYTES }).success).toBe(true);
    expect(SignRequestSchema.safeParse({ kind: 'video', mimeType: 'video/mp4', size: MAX_VIDEO_BYTES + 1 }).success).toBe(false);
  });
  it('refuses a type that does not belong to the kind, in both directions', () => {
    expect(SignRequestSchema.safeParse({ kind: 'video', mimeType: 'image/png', size: 10 }).success).toBe(false);
    expect(SignRequestSchema.safeParse({ kind: 'image', mimeType: 'video/mp4', size: 10 }).success).toBe(false);
    expect(SignRequestSchema.safeParse({ mimeType: 'video/mp4', size: 10 }).success).toBe(false);
  });
  it('refuses a zero, negative or fractional size and unknown fields', () => {
    for (const size of [0, -1, 1.5]) expect(SignRequestSchema.safeParse({ mimeType: 'image/png', size }).success).toBe(false);
    expect(SignRequestSchema.safeParse({ mimeType: 'image/png', size: 10, folder: 'x' }).success).toBe(false);
  });
  it('ownsPublicId looks in the folder of the kind', () => {
    expect(ownsPublicId('u1', 'reels/u1/abc', 'video')).toBe(true);
    expect(ownsPublicId('u1', 'reels/u1/abc')).toBe(false);
    expect(ownsPublicId('u1', 'evidence/u1/abc', 'video')).toBe(false);
    expect(ownsPublicId('u1', 'reels/u2/abc', 'video')).toBe(false);
  });
});

describe('telemetry', () => {
  const points = [{ t: 0, x: 0, y: 0 }, { t: 0.5, x: 0.1, y: 0.4 }, { t: 1, x: -0.2, y: 0.9 }];
  it('sampleAt gives the last sample at or before the time', () => {
    expect(sampleAt(points, 0)).toEqual(points[0]);
    expect(sampleAt(points, 0.49)).toEqual(points[0]);
    expect(sampleAt(points, 0.5)).toEqual(points[1]);
    expect(sampleAt(points, 99)).toEqual(points[2]);
  });
  it('sampleAt is null before the first sample and for an empty trace', () => {
    expect(sampleAt([{ t: 1, x: 0, y: 0 }], 0.5)).toBeNull();
    expect(sampleAt([], 3)).toBeNull();
  });
  it('requires increasing time, a bounded size and values in -1..1', () => {
    expect(TelemetrySchema.safeParse(points).success).toBe(true);
    expect(TelemetrySchema.safeParse([points[1], points[0]]).success).toBe(false);
    expect(TelemetrySchema.safeParse([points[0], points[0]]).success).toBe(false);
    expect(TelemetrySchema.safeParse([{ t: 0, x: 2, y: 0 }]).success).toBe(false);
    expect(TelemetrySchema.safeParse(Array.from({ length: MAX_TELEMETRY_POINTS + 1 }, (_, i) => ({ t: i / 10, x: 0, y: 0 }))).success).toBe(false);
  });
});

describe('CreateReelSchema', () => {
  const ok = { caption: ' POV ', publicId: 'reels/u/abc', clientRequestId: UUID };
  it('trims, and needs a request id', () => {
    expect(CreateReelSchema.parse(ok).caption).toBe('POV');
    expect(CreateReelSchema.safeParse({ caption: 'x', publicId: 'reels/u/abc' }).success).toBe(false);
  });
  it('refuses a url, an author or a date from the client', () => {
    for (const extra of [{ videoUrl: 'https://x.test/v.mp4' }, { authorUid: 'u' }, { createdAt: '2026-01-01T00:00:00Z' }]) {
      expect(CreateReelSchema.safeParse({ ...ok, ...extra }).success).toBe(false);
    }
  });
});

describe('real-time events', () => {
  it('has exactly the five names the API publishes', () => {
    expect([...PULSE_EVENT_NAMES].sort()).toEqual(['match.inserted', 'petition.updated', 'post.inserted', 'reaction.inserted', 'reel.inserted']);
  });
  it('parses a good payload and drops an unknown name or a wrong shape', () => {
    expect(parsePulseEvent('petition.updated', { _id: ID, signatures: 3 })).toEqual({ name: 'petition.updated', data: { _id: ID, signatures: 3 } });
    expect(parsePulseEvent('petition.updated', { _id: ID, signatures: -1 })).toBeNull();
    expect(parsePulseEvent('petition.updated', { _id: 'nope', signatures: 1 })).toBeNull();
    expect(parsePulseEvent('constructor', {})).toBeNull();
    expect(parsePulseEvent('__proto__', {})).toBeNull();
  });
});

describe('petition schemas', () => {
  it('count is a non-negative integer', () => {
    expect(PetitionUpdateSchema.safeParse({ _id: ID, signatures: 1.5 }).success).toBe(false);
    expect(SignPetitionResultSchema.safeParse({ signatures: 2, alreadySigned: true }).success).toBe(true);
    expect(SignPetitionResultSchema.safeParse({ signatures: 2 }).success).toBe(false);
  });
});
