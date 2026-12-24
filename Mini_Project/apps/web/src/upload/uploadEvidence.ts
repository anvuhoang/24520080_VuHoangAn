// apps/web/src/upload/uploadEvidence.ts — the three steps of a post or a reel, in order: ask the API to sign, POST the file to
// Cloudinary, then tell the API which file the post is about. A failure at any step stops the next one.
// No file byte goes through our server: the API only signs, then records the public id it can verify at Cloudinary.
import { SignRequestSchema, MEDIA_RULES, type MediaKind } from '@s3t/contracts/media';
import type { Post } from '@s3t/contracts/post';
import type { Reel, TelemetryPoint } from '@s3t/contracts/reel';
import { createPost, createReel, requestUpload } from '../api/client.ts';
import { uploadFile } from './uploadFile.ts';

const NOUN = { image: 'image', video: 'video' } as const;

// Checked in the browser to spare a request; the API checks again, and Cloudinary refuses the formats it was not told to allow.
export function fileProblem(file: { type: string; size: number } | null, kind: MediaKind = 'image'): string | null {
  if (!file) return `Choose ${kind === 'image' ? 'an image' : 'a video'} first.`;
  const result = SignRequestSchema.safeParse({ kind, mimeType: file.type, size: file.size });
  if (result.success) return null;
  const rules = MEDIA_RULES[kind];
  if (!rules.mimeTypes.includes(file.type)) return kind === 'image' ? 'Use a JPEG, PNG or WebP image.' : 'Use an MP4, WebM or MOV video.';
  if (file.size === 0) return 'This file is empty.';
  return `The ${NOUN[kind]} must be ${rules.maxBytes / (1024 * 1024)} MB or smaller.`;
}

interface Transfer {
  file: File;
  getToken: () => Promise<string>;
  onSigned?: (publicId: string) => void;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

async function signAndUpload(kind: MediaKind, { file, getToken, onSigned, onProgress, signal }: Transfer): Promise<string> {
  const token = await getToken();
  const signed = await requestUpload(token, { kind, mimeType: file.type, size: file.size }, signal);
  onSigned?.(signed.publicId);
  const result = await uploadFile({ signed, file, ...(onProgress ? { onProgress } : {}), ...(signal ? { signal } : {}) });
  if (result.public_id !== signed.publicId) throw new Error('The storage kept the file under another name.');
  return result.public_id;
}

export interface EvidenceUpload extends Transfer {
  caption: string;
  // made once per publish and kept for every retry: the API answers a repeat with the post it already made
  clientRequestId: string;
}

export async function uploadEvidence({ caption, clientRequestId, ...transfer }: EvidenceUpload): Promise<Post> {
  const publicId = await signAndUpload('image', transfer);
  // a fresh token: the upload can take longer than what is left of the first one
  return createPost(await transfer.getToken(), { caption, publicId, clientRequestId }, transfer.signal);
}

export interface ReelUpload extends Transfer {
  caption: string;
  clientRequestId: string;
  telemetry?: TelemetryPoint[];
}

export async function uploadReel({ caption, clientRequestId, telemetry, ...transfer }: ReelUpload): Promise<Reel> {
  const publicId = await signAndUpload('video', transfer);
  return createReel(await transfer.getToken(), { caption, publicId, clientRequestId, ...(telemetry ? { telemetry } : {}) }, transfer.signal);
}
