// apps/api/src/routes/uploads.ts — what the posts route and the reels route share: check a finished direct upload before anything is stored.
import { MEDIA_RULES, ownsPublicId, type MediaKind } from '@s3t/contracts/media';
import type { Media } from '../cloudinary.ts';

export type UploadCheck = { ok: true; secureUrl: string } | { ok: false; status: number; error: string };

const REFUSED = { image: 'The image must be a JPEG, PNG or WebP of at most 5 MB.', video: 'The video must be an MP4, WebM or MOV of at most 50 MB.' } as const;

// Only a file this user uploaded through a signature of this API; and what Cloudinary really stored (the signature cannot limit
// a size) must fit the rules of the kind. The URL comes from Cloudinary's answer: a link written by the client is never saved.
export async function checkUpload(media: Media, uid: string, publicId: string, kind: MediaKind, log: (message: string) => void): Promise<UploadCheck> {
  if (!ownsPublicId(uid, publicId, kind)) return { ok: false, status: 400, error: 'publicId must be one of your own uploads.' };
  const asset = await media.getAsset(publicId, kind);
  if (!asset) return { ok: false, status: 400, error: 'The upload has not finished, or it failed.' };
  const rules = MEDIA_RULES[kind];
  if (asset.bytes > rules.maxBytes || !(rules.formats as readonly string[]).includes(asset.format)) {
    await media.remove(publicId, kind).catch((error: unknown) => log(`[media] could not delete a refused file: ${(error as Error).message}`));
    return { ok: false, status: 400, error: REFUSED[kind] };
  }
  return { ok: true, secureUrl: asset.secureUrl };
}
