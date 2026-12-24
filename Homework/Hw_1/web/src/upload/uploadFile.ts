// Homework/Hw_1/web/src/upload/uploadFile.ts — POST the file straight to Cloudinary with the fields the API signed.
// The browser's own FormData (no 'form-data' package, no Content-Type written by hand: the browser adds the boundary).
// XMLHttpRequest, because fetch cannot report how much of a request body has been sent.
import { UploadResultSchema, type SignResponse, type UploadResult } from '@hw1/contracts/media';

export class UploadError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(status === 0 ? 'The storage could not be reached.' : `The storage refused the file (${status}).`);
    this.name = 'UploadError';
    this.status = status;
  }
}

export interface UploadRequest {
  signed: SignResponse;
  file: Blob;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

// Exactly the signed fields and the file: Cloudinary refuses a field that is not part of the signature.
export function uploadForm({ signed, file }: Pick<UploadRequest, 'signed' | 'file'>): FormData {
  const form = new FormData();
  form.set('api_key', signed.apiKey);
  form.set('timestamp', String(signed.timestamp));
  form.set('signature', signed.signature);
  form.set('public_id', signed.publicId);
  form.set('allowed_formats', signed.allowedFormats);
  form.set('file', file); // last: Cloudinary reads the fields before the file
  return form;
}

export function uploadFile({ signed, file, onProgress, signal }: UploadRequest): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', signed.uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return reject(new UploadError(xhr.status));
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // handled below: an answer that is not JSON is not an upload result
      }
      const parsed = UploadResultSchema.safeParse(body);
      if (!parsed.success) return reject(new Error('The storage answered with data this app does not understand.'));
      return resolve(parsed.data);
    };
    xhr.onerror = () => reject(new UploadError(0));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(uploadForm({ signed, file }));
  });
}
