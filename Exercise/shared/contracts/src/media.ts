// Exercise/shared/contracts/src/media.ts — the rules of a media upload, shared by the browser (first check) and the API (the one that counts).
import { z } from 'zod';

export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// A signed upload URL is valid for two minutes (the exercise asks for at most 300 s).
export const SIGNED_URL_TTL_SECONDS = 120;

export const EXTENSION_OF: Readonly<Record<AllowedMimeType, string>> = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
});

// `size` is an integer number of bytes: a negative, fractional or zero size is refused, not only one that is too big.
export const SignRequestSchema = z
  .object({
    mimeType: z.enum(ALLOWED_MIME_TYPES),
    size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  })
  .strict();
export type SignRequest = z.infer<typeof SignRequestSchema>;

// The headers in `requiredHeaders` are part of the signature: the PUT must send exactly these.
export const SignResponseSchema = z.object({
  uploadUrl: z.url({ protocol: /^https?$/ }),
  publicUrl: z.url({ protocol: /^https?$/ }),
  key: z.string().min(1),
  expiresIn: z.number().int().positive(),
  requiredHeaders: z.record(z.string(), z.string()),
});
export type SignResponse = z.infer<typeof SignResponseSchema>;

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
