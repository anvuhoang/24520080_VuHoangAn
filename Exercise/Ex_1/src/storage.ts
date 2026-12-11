// Exercise/Ex_1/src/storage.ts — S3-compatible object storage (Cloudflare R2, AWS S3). The API signs; the browser uploads.
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { StorageConfig } from './config.ts';

export interface SignedPut {
  uploadUrl: string;
  publicUrl: string;
  // Headers that are part of the signature. The browser sends Content-Length by itself and cannot override it.
  requiredHeaders: Record<string, string>;
}

export interface Storage {
  publicBaseUrl: string;
  signPut(input: { key: string; contentType: string; contentLength: number; expiresIn: number }): Promise<SignedPut>;
  exists(key: string): Promise<boolean>;
  putObject(input: { key: string; body: Uint8Array; contentType: string }): Promise<string>;
}

export function createS3Storage(config: StorageConfig): Storage {
  const client = new S3Client({
    region: config.region,
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // Since 2025 the SDK adds a CRC32 checksum to every PutObject by default. In a presigned URL that checksum is the
    // one of an EMPTY body (x-amz-checksum-crc32=AAAAAA==), so the real upload would not match it. Only when required.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  const publicUrlOf = (key: string) => `${config.publicBaseUrl}/${key}`;

  return {
    publicBaseUrl: config.publicBaseUrl,

    async signPut({ key, contentType, contentLength, expiresIn }) {
      const command = new PutObjectCommand({ Bucket: config.bucket, Key: key, ContentType: contentType, ContentLength: contentLength });
      // content-type AND content-length are signed: the storage refuses a PUT of another type or another size
      // than the one the API checked. Without content-length a client could declare 1 kB and upload 5 GB.
      const uploadUrl = await getSignedUrl(client, command, {
        expiresIn,
        signableHeaders: new Set(['content-type', 'content-length']),
      });
      return { uploadUrl, publicUrl: publicUrlOf(key), requiredHeaders: { 'Content-Type': contentType } };
    },

    async exists(key) {
      try {
        await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
        return true;
      } catch (error) {
        const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
        if (status === 404 || (error as { name?: string }).name === 'NotFound') return false;
        throw error;
      }
    },

    async putObject({ key, body, contentType }) {
      await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType }));
      return publicUrlOf(key);
    },
  };
}
