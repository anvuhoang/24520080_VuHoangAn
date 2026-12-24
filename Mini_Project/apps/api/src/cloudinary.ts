// apps/api/src/cloudinary.ts — Cloudinary: signed direct upload (the API signs, the browser uploads), a look-up of what
// was uploaded, and a delete. No SDK: three small HTTP calls and one SHA-1, each testable on its own.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ALLOWED_FORMATS, MEDIA_RULES, SIGNATURE_TTL_SECONDS, type MediaKind, type SignResponse } from '@s3t/contracts/media';
import type { CloudinaryConfig } from './config.ts';

export interface Asset {
  publicId: string;
  bytes: number;
  format: string;
  secureUrl: string;
}

export interface Media {
  sign(publicId: string, kind?: MediaKind): SignResponse;
  getAsset(publicId: string, kind?: MediaKind): Promise<Asset | null>;
  remove(publicId: string, kind?: MediaKind): Promise<void>;
  // The one file that does pass through the API (the avatar): signed upload made by the server.
  uploadImage(input: { publicId: string; body: Uint8Array; contentType: string }): Promise<string>;
}

// The signature of Cloudinary: every field that is sent, except file, cloud_name, resource_type and api_key, as `name=value`,
// sorted by name and joined with `&`; the API secret is appended with no separator; SHA-1, hex.
// Documented example: { eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: 1315060510 },
// secret 'abcd' -> bfd09f95f331f558cbd1320e67aa8d488770583e.
export function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const toSign = Object.entries(params)
    .filter(([name]) => !['file', 'cloud_name', 'resource_type', 'api_key', 'signature'].includes(name))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join('&');
  return createHash('sha1').update(toSign + apiSecret).digest('hex');
}

const AssetSchema = z.object({
  public_id: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  format: z.string().min(1),
  secure_url: z.url({ protocol: /^https?$/ }),
});

const UploadAnswerSchema = z.object({ secure_url: z.url({ protocol: /^https?$/ }) });

export const ALLOWED_FORMATS_PARAM = ALLOWED_FORMATS.join(',');
const formatsOf = (kind: MediaKind) => MEDIA_RULES[kind].formats.join(',');

export function createCloudinaryMedia(config: CloudinaryConfig, now: () => number = () => Date.now(), fetchImpl: typeof fetch = fetch): Media {
  const base = `${config.apiBase}/v1_1/${encodeURIComponent(config.cloudName)}`;
  const basicAuth = `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString('base64')}`;
  const idPath = (publicId: string) => publicId.split('/').map(encodeURIComponent).join('/');

  return {
    sign(publicId, kind = 'image') {
      const timestamp = Math.floor(now() / 1000);
      const allowedFormats = formatsOf(kind);
      // public_id and allowed_formats are signed: Cloudinary refuses an upload that changes them.
      const signature = signParams({ allowed_formats: allowedFormats, public_id: publicId, timestamp }, config.apiSecret);
      return {
        uploadUrl: `${base}/${kind}/upload`,
        resourceType: kind,
        cloudName: config.cloudName,
        apiKey: config.apiKey,
        timestamp,
        signature,
        publicId,
        allowedFormats,
        ttl: SIGNATURE_TTL_SECONDS,
      };
    },

    async getAsset(publicId, kind = 'image') {
      const response = await fetchImpl(`${base}/resources/${kind}/upload/${idPath(publicId)}`, { headers: { Authorization: basicAuth } });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Cloudinary look-up failed (${response.status}).`);
      const parsed = AssetSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error('Cloudinary answered with data this API does not understand.');
      return { publicId: parsed.data.public_id, bytes: parsed.data.bytes, format: parsed.data.format, secureUrl: parsed.data.secure_url };
    },

    async remove(publicId, kind = 'image') {
      const response = await fetchImpl(`${base}/resources/${kind}/upload`, {
        method: 'DELETE',
        headers: { Authorization: basicAuth, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ 'public_ids[]': publicId }),
      });
      if (!response.ok) throw new Error(`Cloudinary delete failed (${response.status}).`);
    },

    async uploadImage({ publicId, body, contentType }) {
      const timestamp = Math.floor(now() / 1000);
      const signature = signParams({ allowed_formats: ALLOWED_FORMATS_PARAM, overwrite: 'true', public_id: publicId, timestamp }, config.apiSecret);
      const form = new FormData();
      form.set('api_key', config.apiKey);
      form.set('timestamp', String(timestamp));
      form.set('signature', signature);
      form.set('public_id', publicId);
      form.set('allowed_formats', ALLOWED_FORMATS_PARAM);
      form.set('overwrite', 'true');
      form.set('file', new Blob([body], { type: contentType }), 'avatar');
      const response = await fetchImpl(`${base}/image/upload`, { method: 'POST', body: form });
      if (!response.ok) throw new Error(`Cloudinary upload failed (${response.status}).`);
      const parsed = UploadAnswerSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error('Cloudinary answered with data this API does not understand.');
      return parsed.data.secure_url;
    },
  };
}
