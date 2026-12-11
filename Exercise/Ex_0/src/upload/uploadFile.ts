// Exercise/Ex_0/src/upload/uploadFile.ts — PUT the file straight to object storage with the signed URL.
// XMLHttpRequest, because fetch cannot report how much of a request body has been sent.

export class UploadError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(status === 0 ? 'The storage could not be reached.' : `The storage refused the file (${status}).`);
    this.name = 'UploadError';
    this.status = status;
  }
}

export interface UploadRequest {
  url: string;
  headers: Record<string, string>;
  file: Blob;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export function uploadFile({ url, headers, file, onProgress, signal }: UploadRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new UploadError(xhr.status)));
    xhr.onerror = () => reject(new UploadError(0));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}
