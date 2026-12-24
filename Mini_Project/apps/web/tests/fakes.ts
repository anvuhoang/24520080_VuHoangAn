// apps/web/tests/fakes.ts — the outside world in a few lines: authentication, live events, the API and XMLHttpRequest.
import { vi } from 'vitest';
import type { Post } from '@s3t/contracts/post';
import type { AuthClient, SessionUser } from '../src/auth/authClient.ts';
import type { RealtimeSource } from '../src/feed/realtime.ts';

export const ALICE: SessionUser = { uid: 'alice', email: 'alice@example.com', displayName: 'Alice', getIdToken: async () => 'token-alice' };

export function fakeAuth(initial: SessionUser | null = null) {
  let user = initial;
  const listeners = new Set<(user: SessionUser | null) => void>();
  const set = (next: SessionUser | null) => {
    user = next;
    listeners.forEach((listener) => listener(user));
  };
  const client = {
    subscribe: vi.fn((listener: (user: SessionUser | null) => void) => {
      listeners.add(listener);
      listener(user);
      return () => {
        listeners.delete(listener);
      };
    }),
    signIn: vi.fn(async (_email: string, _password: string) => set(ALICE)),
    signUp: vi.fn(async (_email: string, _password: string) => set(ALICE)),
    signOut: vi.fn(async () => set(null)),
  } satisfies AuthClient;
  return { client, listeners };
}

export function fakeRealtime() {
  const handlers = new Set<(name: string, payload: unknown) => void>();
  const source = {
    subscribe: vi.fn((onEvent: (name: string, payload: unknown) => void) => {
      handlers.add(onEvent);
      return () => {
        handlers.delete(onEvent);
      };
    }),
  } satisfies RealtimeSource;
  return { source, handlers, emit: (payload: unknown, name = 'post.inserted') => handlers.forEach((handler) => handler(name, payload)) };
}

export const post = (n: number, extra: Partial<Post> = {}): Post => ({
  _id: n.toString(16).padStart(24, '0'),
  authorUid: `uid-${n}`,
  username: `User ${n}`,
  caption: `Evidence ${n}`,
  mediaUrl: `https://cdn.test/evidence/uid-${n}/${n}.png`,
  createdAt: new Date(Date.UTC(2026, 11, 11, 10, n)).toISOString(),
  ...extra,
});

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export interface Call {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

// An API in memory: GET posts, sign, create, avatar. `override` lets a test answer one call differently.
export function fakeApi(initial: Post[] = []) {
  const state = {
    posts: [...initial],
    calls: [] as Call[],
    override: null as null | ((call: Call) => Response | Promise<Response> | null),
    next: 100,
    nextSign: 100, // each signature names a new file, as the real API does
  };
  const fetchMock = vi.fn(async (input: string, init: RequestInit = {}) => {
    const call: Call = {
      method: init.method ?? 'GET',
      url: input,
      headers: (init.headers ?? {}) as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
    };
    state.calls.push(call);
    const forced = state.override?.(call);
    if (forced) return forced;
    if (call.url === '/api/v2/posts' && call.method === 'GET') return json(state.posts);
    if (call.url === '/api/v2/media/sign') {
      return json({
        uploadUrl: 'https://api.cloudinary.test/v1_1/demo/image/upload',
        cloudName: 'demo',
        apiKey: '1234',
        timestamp: 1_765_447_200,
        signature: 'a'.repeat(40),
        publicId: `evidence/alice/${state.nextSign++}`,
        allowedFormats: 'jpg,png,webp',
        ttl: 3600,
      });
    }
    if (call.url === '/api/v2/posts' && call.method === 'POST') {
      const body = call.body as { caption: string; publicId: string };
      return json(post(state.next++, { authorUid: 'alice', username: 'Alice', caption: body.caption, mediaUrl: `https://res.cloudinary.test/demo/image/upload/${body.publicId}.png`, createdAt: '2026-12-11T12:00:00.000Z' }), 201);
    }
    if (call.url === '/api/v2/avatar') return json({ avatarUrl: 'https://cdn.test/avatars/alice.png' }, 201);
    return json({ error: 'Not found.' }, 404);
  });
  const gets = () => state.calls.filter((c) => c.method === 'GET');
  const posts = () => state.calls.filter((c) => c.method === 'POST');
  return { state, fetchMock, gets, posts };
}

// XMLHttpRequest stand-in: the test decides when the upload progresses and how it ends. Like Cloudinary, it answers an upload
// with the public id it was sent.
export class FakeXhr {
  static instances: FakeXhr[] = [];
  static auto: number | null = 200; // answer at once with this status; null: the test answers
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  responseText = '';
  aborted = false;
  upload: { onprogress: null | ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) } = { onprogress: null };
  onload: null | (() => void) = null;
  onerror: null | (() => void) = null;
  onabort: null | (() => void) = null;

  constructor() {
    FakeXhr.instances.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
    if (FakeXhr.auto !== null) queueMicrotask(() => this.respond(FakeXhr.auto as number));
  }
  progress(fraction: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded: fraction * 100, total: 100 });
  }
  respond(status: number, text?: string) {
    this.status = status;
    const publicId = this.body instanceof FormData ? String(this.body.get('public_id')) : 'unknown';
    this.responseText = text ?? JSON.stringify({ public_id: publicId, secure_url: `https://res.cloudinary.test/demo/image/upload/${publicId}.png`, bytes: 100, format: 'png' });
    this.onload?.();
  }
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
  static reset() {
    FakeXhr.instances = [];
    FakeXhr.auto = 200;
  }
}

export const pngFile = (name = 'proof.png', size = 100, type = 'image/png') => new File([new Uint8Array(size)], name, { type });
