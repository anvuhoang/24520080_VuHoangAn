// apps/web/src/upload/usePendingEvidence.ts — optimistic publishing. The card of a new post appears the moment the user
// presses Publish, with a preview of the chosen file, and is replaced by the real post when the API confirms it. If something
// fails the card stays, says why, and offers Retry or Dismiss: nothing is stuck "pending" without a way out.
import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { Post } from '@s3t/contracts/post';
import type { SessionUser } from '../auth/authClient.ts';
import { uploadEvidence } from './uploadEvidence.ts';

export interface PendingItem {
  id: string;
  caption: string;
  previewUrl: string;
  // the Cloudinary name, known once the API has signed; it lets the feed recognize the real post when it arrives first
  publicId: string | null;
  status: 'sending' | 'failed';
  progress: number;
  error: string | null;
}

type Action =
  | { type: 'add'; item: PendingItem }
  | { type: 'signed'; id: string; publicId: string }
  | { type: 'progress'; id: string; progress: number }
  | { type: 'retry'; id: string }
  | { type: 'failed'; id: string; error: string }
  | { type: 'remove'; id: string };

export function pendingReducer(items: readonly PendingItem[], action: Action): PendingItem[] {
  switch (action.type) {
    case 'add':
      return [action.item, ...items];
    case 'remove':
      return items.filter((item) => item.id !== action.id);
    case 'signed':
      return items.map((item) => (item.id === action.id ? { ...item, publicId: action.publicId } : item));
    case 'progress':
      return items.map((item) => (item.id === action.id && item.status === 'sending' ? { ...item, progress: action.progress } : item));
    case 'retry':
      return items.map((item) => (item.id === action.id ? { ...item, status: 'sending', progress: 0, error: null } : item));
    case 'failed':
      return items.map((item) => (item.id === action.id ? { ...item, status: 'failed', error: action.error } : item));
  }
}

// A pending card is hidden once the feed holds the real post of the same file. A real-time event can arrive before the answer
// of the API; without this the evidence would show twice for a moment.
export function withoutPublished(items: readonly PendingItem[], posts: readonly Post[]): PendingItem[] {
  return items.filter((item) => item.publicId === null || !posts.some((post) => post.mediaUrl.includes(item.publicId as string)));
}

export interface PendingEvidence {
  items: PendingItem[];
  message: string;
  publish: (file: File, caption: string) => void;
  retry: (id: string) => void;
  cancel: (id: string) => void;
  dismiss: (id: string) => void;
}

export function usePendingEvidence(user: SessionUser | null, onCreated: (post: Post) => void): PendingEvidence {
  const [items, dispatch] = useReducer(pendingReducer, []);
  const [message, setMessage] = useReducer((_: string, next: string) => next, '');
  const files = useRef(new Map<string, { file: File; caption: string }>());
  const controllers = useRef(new Map<string, AbortController>());
  const previews = useRef(new Map<string, string>());
  const userRef = useRef(user);
  const createdRef = useRef(onCreated);
  useEffect(() => {
    userRef.current = user;
    createdRef.current = onCreated;
  });

  const forget = useCallback((id: string) => {
    files.current.delete(id);
    controllers.current.delete(id);
    const url = previews.current.get(id);
    if (url) URL.revokeObjectURL(url);
    previews.current.delete(id);
  }, []);

  const run = useCallback(
    async (id: string) => {
      const entry = files.current.get(id);
      const current = userRef.current;
      if (!entry || !current) return;
      const controller = new AbortController();
      controllers.current.set(id, controller);
      try {
        const post = await uploadEvidence({
          file: entry.file,
          caption: entry.caption,
          clientRequestId: id, // the id of the card: a retry of the same card can never make a second post
          getToken: () => current.getIdToken(),
          onSigned: (publicId) => dispatch({ type: 'signed', id, publicId }),
          onProgress: (progress) => dispatch({ type: 'progress', id, progress }),
          signal: controller.signal,
        });
        dispatch({ type: 'remove', id });
        forget(id);
        createdRef.current(post);
        setMessage('Evidence published.');
      } catch (error) {
        if (controller.signal.aborted) {
          dispatch({ type: 'remove', id });
          forget(id);
          setMessage('Upload cancelled.');
        } else {
          dispatch({ type: 'failed', id, error: (error as Error).message });
          controllers.current.delete(id);
          setMessage(`Not published: ${(error as Error).message}`);
        }
      }
    },
    [forget]
  );

  const publish = useCallback(
    (file: File, caption: string) => {
      const id = crypto.randomUUID();
      const previewUrl = URL.createObjectURL(file);
      files.current.set(id, { file, caption });
      previews.current.set(id, previewUrl);
      dispatch({ type: 'add', item: { id, caption, previewUrl, publicId: null, status: 'sending', progress: 0, error: null } });
      setMessage('Publishing…');
      void run(id);
    },
    [run]
  );

  const retry = useCallback(
    (id: string) => {
      dispatch({ type: 'retry', id });
      setMessage('Publishing…');
      void run(id);
    },
    [run]
  );

  const cancel = useCallback((id: string) => controllers.current.get(id)?.abort(), []);

  const dismiss = useCallback(
    (id: string) => {
      dispatch({ type: 'remove', id });
      forget(id);
    },
    [forget]
  );

  // leaving the page aborts every upload that is still running and frees the previews
  useEffect(() => {
    const running = controllers.current;
    const urls = previews.current;
    return () => {
      running.forEach((controller) => controller.abort());
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  return { items, message, publish, retry, cancel, dismiss };
}
