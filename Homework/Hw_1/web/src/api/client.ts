// Homework/Hw_1/web/src/api/client.ts — the calls to the API. Every answer is checked for its status AND its shape before use.
import { SignResponseSchema, type AllowedMimeType, type SignResponse } from '@hw1/contracts/media';
import { PostListSchema, PostSchema, type Post } from '@hw1/contracts/post';
import { z } from 'zod';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const ErrorBodySchema = z.object({ error: z.string() });

async function readJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  if (!response.ok) {
    const body = ErrorBodySchema.safeParse(await response.json().catch(() => null));
    throw new ApiError(response.status, body.success ? body.data.error : `Request failed (${response.status})`);
  }
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ApiError(response.status, 'The server answered with data this app does not understand.');
  return parsed.data;
}

const authHeaders = (token: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` });

export const fetchPosts = async (signal?: AbortSignal): Promise<Post[]> =>
  readJson(await fetch('/api/v2/posts', signal ? { signal } : {}), PostListSchema);

export const requestUpload = async (token: string, input: { mimeType: AllowedMimeType; size: number }, signal?: AbortSignal): Promise<SignResponse> =>
  readJson(
    await fetch('/api/v2/media/sign', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(input), ...(signal ? { signal } : {}) }),
    SignResponseSchema
  );

export const createPost = async (token: string, input: { caption: string; publicId: string }, signal?: AbortSignal): Promise<Post> =>
  readJson(
    await fetch('/api/v2/posts', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(input), ...(signal ? { signal } : {}) }),
    PostSchema
  );
