// Homework/Hw_1/web/src/upload/uploadEvidence.ts — the three steps of a post, in order: ask the API to sign, POST the file to
// Cloudinary, then tell the API which file the post is about. A failure at any step stops the next one.
import { SignRequestSchema, type AllowedMimeType } from '@hw1/contracts/media';
import type { Post } from '@hw1/contracts/post';
import { createPost, requestUpload } from '../api/client.ts';
import { uploadFile } from './uploadFile.ts';

// Checked in the browser to spare a request; the API checks again, and Cloudinary refuses the formats it was not told to allow.
export function fileProblem(file: { type: string; size: number } | null): string | null {
  if (!file) return 'Choose an image first.';
  const result = SignRequestSchema.safeParse({ mimeType: file.type, size: file.size });
  if (result.success) return null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Use a JPEG, PNG or WebP image.';
  if (file.size === 0) return 'This file is empty.';
  return 'The image must be 5 MB or smaller.';
}

export interface EvidenceUpload {
  file: File;
  caption: string;
  getToken: () => Promise<string>;
  onSigned?: (publicId: string) => void;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export async function uploadEvidence({ file, caption, getToken, onSigned, onProgress, signal }: EvidenceUpload): Promise<Post> {
  const token = await getToken();
  const signed = await requestUpload(token, { mimeType: file.type as AllowedMimeType, size: file.size }, signal);
  onSigned?.(signed.publicId);
  const result = await uploadFile({ signed, file, ...(onProgress ? { onProgress } : {}), ...(signal ? { signal } : {}) });
  if (result.public_id !== signed.publicId) throw new Error('The storage kept the file under another name.');
  // a fresh token: the upload can take longer than what is left of the first one
  return createPost(await getToken(), { caption, publicId: result.public_id }, signal);
}
