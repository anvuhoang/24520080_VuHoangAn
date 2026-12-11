// Exercise/Ex_0/tests/deckReference.test.tsx — the slide 23 hook and schema and the slide 24 upload component, as written.
// Only the scaffolding is mine: the Firebase `auth` object, the pusher stand-in and the harness components.
import React, { useEffect, useId, useState } from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { pngFile, post } from './fakes.ts';

afterEach(() => vi.restoreAllMocks());

// --- slide 23, src/types/post.ts, as written ---
const PostSchema = z.object({
  _id: z.string(),
  authorUid: z.string(),
  username: z.string(),
  caption: z.string(),
  mediaUrl: z.string().url(),
  createdAt: z.string().datetime(),
});
type Post = z.infer<typeof PostSchema>;

// --- slide 23, src/hooks/useSocialFeed.ts, as written (Pusher is a stand-in) ---
const channel = { bind: vi.fn(), unbind_all: vi.fn() };
const pusher = { subscribe: () => channel, unsubscribe: vi.fn(), disconnect: vi.fn() };
function useSocialFeed(initialPosts: Post[]) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  useEffect(() => {
    const channel = pusher.subscribe();
    channel.bind('inserted', (rawDoc: unknown) => {
      const parsed = PostSchema.safeParse(rawDoc);
      if (!parsed.success) return;
      const doc = parsed.data;
      setPosts((prev) => (prev.some((p) => p._id === doc._id) ? prev : [doc, ...prev]));
    });
    return () => {
      channel.unbind_all();
      pusher.unsubscribe();
      pusher.disconnect();
    };
  }, []);
  return { posts };
}
// --------------------------------------------------------------------------------

describe('slide 23', () => {
  it('useState(initialPosts) ignores posts that arrive after the first render: a feed loaded from the API stays EMPTY', () => {
    const { result, rerender } = renderHook(({ initial }) => useSocialFeed(initial), { initialProps: { initial: [] as Post[] } });
    rerender({ initial: [post(1), post(2)] }); // the fetch has answered
    expect(result.current.posts).toEqual([]);
  });

  it('its PostSchema accepts a javascript: URL and a data: URL as media', () => {
    expect(PostSchema.safeParse({ ...post(1), mediaUrl: 'javascript:alert(1)' }).success).toBe(true);
    expect(PostSchema.safeParse({ ...post(1), mediaUrl: 'data:text/html,<script>1</script>' }).success).toBe(true);
  });
});

// --- slide 24, src/components/MediaUpload.tsx, as written (`auth` is passed in; the unused `progress` is as on the slide) ---
type SlideAuth = { currentUser: { getIdToken: () => Promise<string> } | null };
const makeMediaUpload = (auth: SlideAuth): React.FC => () => {
  const fileInputId = useId();
  const [uploading, setUploading] = useState(false);
  const [_progress, _setProgress] = useState<number>(0);
  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return alert('File exceeds 5MB limit');
    setUploading(true);
    const idToken = await auth.currentUser?.getIdToken();
    const res = await fetch('/api/v2/media/sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ mimeType: file.type, size: file.size }),
    });
    const { uploadUrl } = await res.json();
    await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    setUploading(false);
  };
  return (
    <div className="upload-container">
      <label htmlFor={fileInputId}>Upload Verified Evidence</label>
      <input id={fileInputId} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUpload} disabled={uploading} />
    </div>
  );
};
// -----------------------------------------------------------------------------------------------------------------------------

const signedIn: SlideAuth = { currentUser: { getIdToken: async () => 'token' } };
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function choose(auth: SlideAuth, fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  const MediaUpload = makeMediaUpload(auth);
  render(<MediaUpload />);
  await userEvent.setup().upload(screen.getByLabelText('Upload Verified Evidence'), pngFile());
  await act(async () => {});
}

describe('slide 24 MediaUpload', () => {
  it('does not look at the answer of the sign request: after a 401 it sends the file to "undefined"', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer({ error: 'no' }, 401)).mockResolvedValueOnce(answer({}, 404));
    await choose(signedIn, fetchMock);
    expect(fetchMock.mock.calls[1]?.[0]).toBeUndefined();
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: 'PUT' });
  });

  it('does not look at the answer of the PUT: a refused upload looks exactly like a success', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer({ uploadUrl: 'https://s.test/x' })).mockResolvedValueOnce(answer({}, 403));
    await choose(signedIn, fetchMock);
    expect(screen.getByLabelText('Upload Verified Evidence')).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/fail|refused|error/i)).toBeNull();
  });

  it('shows no progress at all: the state is declared and never used', async () => {
    const fetchMock = vi.fn(() => new Promise(() => {}));
    await choose(signedIn, fetchMock);
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('sends "Bearer undefined" when nobody is signed in', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer({ uploadUrl: 'https://s.test/x' })).mockResolvedValueOnce(answer({}));
    await choose({ currentUser: null }, fetchMock);
    expect((fetchMock.mock.calls[0]?.[1] as { headers: Record<string, string> }).headers['Authorization']).toBe('Bearer undefined');
  });

  it('stays disabled for ever after a network failure (no try/finally), and the rejection is unhandled', async () => {
    // take over the unhandled-rejection event for this test, so the failure can be seen instead of failing the run
    const previous = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    const unhandled: unknown[] = [];
    process.on('unhandledRejection', (reason) => unhandled.push(reason));
    try {
      await choose(signedIn, vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(screen.getByLabelText('Upload Verified Evidence')).toBeDisabled();
      expect(unhandled).toHaveLength(1);
      expect(String(unhandled[0])).toContain('Failed to fetch');
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const listener of previous) process.on('unhandledRejection', listener);
    }
  });
});
