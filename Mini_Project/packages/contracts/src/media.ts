// packages/contracts/src/media.ts — the rules of a media upload, shared by the browser (first check) and the API (the one that counts).
// The storage is Cloudinary with a SIGNED direct upload: the API signs, the browser posts the file to Cloudinary.
import { z } from 'zod';

export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

// Cloudinary names a format by its extension. `allowed_formats` is part of the signature, so Cloudinary itself rejects the others.
export const ALLOWED_FORMATS = ['jpg', 'png', 'webp'] as const;
export type AllowedFormat = (typeof ALLOWED_FORMATS)[number];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Cloudinary accepts a signature for one hour after its `timestamp`. The slide asks for exactly that: ttl 3600.
export const SIGNATURE_TTL_SECONDS = 3600;

// Every post lives in this folder, then in one folder per user: `evidence/<uid>/<random>`.
export const EVIDENCE_FOLDER = 'evidence';

// A reel is a short video, uploaded the same way (signed, direct) to its own folder with its own limits.
export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export const ALLOWED_VIDEO_FORMATS = ['mp4', 'webm', 'mov'] as const;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const REEL_FOLDER = 'reels';

export type MediaKind = 'image' | 'video';
// Everything that differs between the two kinds, in one place, so the API, the browser and the tests cannot disagree.
export const MEDIA_RULES = {
  image: { folder: EVIDENCE_FOLDER, formats: ALLOWED_FORMATS, mimeTypes: ALLOWED_MIME_TYPES as readonly string[], maxBytes: MAX_UPLOAD_BYTES },
  video: { folder: REEL_FOLDER, formats: ALLOWED_VIDEO_FORMATS, mimeTypes: ALLOWED_VIDEO_MIME_TYPES as readonly string[], maxBytes: MAX_VIDEO_BYTES },
} as const satisfies Record<MediaKind, { folder: string; formats: readonly string[]; mimeTypes: readonly string[]; maxBytes: number }>;

// `size` is an integer number of bytes: a negative, fractional or zero size is refused, not only one that is too big.
// The type must belong to the kind and the size must fit that kind's limit.
export const SignRequestSchema = z
  .object({
    kind: z.enum(['image', 'video']).default('image'),
    mimeType: z.enum([...ALLOWED_MIME_TYPES, ...ALLOWED_VIDEO_MIME_TYPES]),
    size: z.number().int().positive(),
  })
  .strict()
  .superRefine((value, context) => {
    const rules = MEDIA_RULES[value.kind];
    if (!rules.mimeTypes.includes(value.mimeType)) context.addIssue({ code: 'custom', path: ['mimeType'], message: `A ${value.kind} must be ${rules.formats.join(', ')}.` });
    if (value.size > rules.maxBytes) context.addIssue({ code: 'custom', path: ['size'], message: `A ${value.kind} is at most ${rules.maxBytes / (1024 * 1024)} MB.` });
  });
export type SignRequest = z.infer<typeof SignRequestSchema>;

// What the browser needs to post the file to Cloudinary. `publicId`, `allowedFormats` and `timestamp` are in the signature:
// the browser cannot change any of them. `apiKey` is a public identifier; the API secret never leaves the server.
export const SignResponseSchema = z.object({
  uploadUrl: z.url({ protocol: /^https?$/ }),
  cloudName: z.string().min(1),
  apiKey: z.string().min(1),
  timestamp: z.number().int().positive(),
  signature: z.string().regex(/^[0-9a-f]{40,64}$/),
  publicId: z.string().min(1),
  allowedFormats: z.string().min(1),
  resourceType: z.enum(['image', 'video']).default('image'),
  ttl: z.number().int().positive(),
});
export type SignResponse = z.infer<typeof SignResponseSchema>;

// What Cloudinary answers to a finished upload. Only these fields are read.
export const UploadResultSchema = z.object({
  public_id: z.string().min(1),
  secure_url: z.url({ protocol: /^https?$/ }), // https at Cloudinary; the local test double speaks http
  bytes: z.number().int().nonnegative(),
  format: z.string().min(1),
});
export type UploadResult = z.infer<typeof UploadResultSchema>;

// A public id this user may publish: `<folder of the kind>/<uid>/<one segment>`. Nothing else is accepted from the client.
export function ownsPublicId(uid: string, publicId: string, kind: MediaKind = 'image'): boolean {
  const prefix = `${MEDIA_RULES[kind].folder}/${uid}/`;
  if (!publicId.startsWith(prefix)) return false;
  const name = publicId.slice(prefix.length);
  return /^[A-Za-z0-9_-]{1,64}$/.test(name);
}

// The first bytes of the file decide what it is, not its name and not the type the client claims.
//   JPEG: FF D8 FF · PNG: 89 50 4E 47 0D 0A 1A 0A · WebP: "RIFF" ???? "WEBP"
export function sniffImageType(bytes: Uint8Array): AllowedMimeType | null {
  const starts = (offset: number, signature: readonly number[]) =>
    bytes.length >= offset + signature.length && signature.every((value, i) => bytes[offset + i] === value);
  if (starts(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (starts(0, [0x52, 0x49, 0x46, 0x46]) && starts(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  return null;
}

// The number of leading bytes sniffImageType needs.
export const SNIFF_BYTES = 12;

export const EXTENSION_OF: Readonly<Record<AllowedMimeType, string>> = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
});
