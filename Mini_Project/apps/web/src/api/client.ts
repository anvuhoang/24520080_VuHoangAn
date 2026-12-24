// apps/web/src/api/client.ts — the calls to the API. Every answer is checked for its status AND its shape before use.
import { DossierListSchema, DossierSchema, SignPetitionResultSchema, type Dossier, type SignPetitionResult } from '@s3t/contracts/dossier';
import { ReactionSchema, type Reaction, type ReactionInput } from '@s3t/contracts/football';
import { SignResponseSchema, type MediaKind, type SignResponse } from '@s3t/contracts/media';
import { PostListSchema, PostSchema, type Post } from '@s3t/contracts/post';
import { ReelListSchema, ReelSchema, type Reel, type TelemetryPoint } from '@s3t/contracts/reel';
import { TrackerStateSchema, type TrackerState } from '@s3t/contracts/tracker';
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
const withSignal = (signal?: AbortSignal) => (signal ? { signal } : {});

export const fetchPosts = async (signal?: AbortSignal): Promise<Post[]> => readJson(await fetch('/api/v2/posts', withSignal(signal)), PostListSchema);
export const fetchReels = async (signal?: AbortSignal): Promise<Reel[]> => readJson(await fetch('/api/v2/reels', withSignal(signal)), ReelListSchema);
export const fetchDossiers = async (signal?: AbortSignal): Promise<Dossier[]> => readJson(await fetch('/api/v2/dossiers', withSignal(signal)), DossierListSchema);
export const fetchDossier = async (id: string, signal?: AbortSignal): Promise<Dossier> =>
  readJson(await fetch(`/api/v2/dossiers/${encodeURIComponent(id)}`, withSignal(signal)), DossierSchema);
export const fetchTracker = async (signal?: AbortSignal): Promise<TrackerState> => readJson(await fetch('/api/v2/tracker', withSignal(signal)), TrackerStateSchema);

export const requestUpload = async (token: string, input: { kind: MediaKind; mimeType: string; size: number }, signal?: AbortSignal): Promise<SignResponse> =>
  readJson(await fetch('/api/v2/media/sign', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(input), ...withSignal(signal) }), SignResponseSchema);

export const createPost = async (token: string, input: { caption: string; publicId: string; clientRequestId: string }, signal?: AbortSignal): Promise<Post> =>
  readJson(await fetch('/api/v2/posts', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(input), ...withSignal(signal) }), PostSchema);

export const createReel = async (
  token: string,
  input: { caption: string; publicId: string; clientRequestId: string; telemetry?: TelemetryPoint[] },
  signal?: AbortSignal
): Promise<Reel> => readJson(await fetch('/api/v2/reels', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(input), ...withSignal(signal) }), ReelSchema);

export const signPetition = async (token: string, dossierId: string, signal?: AbortSignal): Promise<SignPetitionResult> =>
  readJson(await fetch(`/api/v2/dossiers/${encodeURIComponent(dossierId)}/sign`, { method: 'POST', headers: authHeaders(token), ...withSignal(signal) }), SignPetitionResultSchema);

export const postReaction = async (token: string, input: ReactionInput, signal?: AbortSignal): Promise<Reaction> =>
  readJson(await fetch('/api/v2/tracker/reactions', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(input), ...withSignal(signal) }), ReactionSchema);
