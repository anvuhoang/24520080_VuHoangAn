// packages/contracts/src/post.ts — the evidence post, as it crosses the network. Parsed on both sides of the wire.
import { z } from 'zod';

export const OBJECT_ID = /^[0-9a-f]{24}$/;
export const CAPTION_MAX = 500;
export const USERNAME_MAX = 60;

// What the API sends and what a real-time event carries. Anything else is dropped at the boundary.
export const PostSchema = z.object({
  _id: z.string().regex(OBJECT_ID),
  authorUid: z.string().min(1).max(128),
  username: z.string().min(1).max(USERNAME_MAX),
  caption: z.string().min(1).max(CAPTION_MAX),
  mediaUrl: z.url({ protocol: /^https?$/ }),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Post = z.infer<typeof PostSchema>;

export const PostListSchema = z.array(PostSchema);

// What a client may send to create a post. `strict`: a body that carries authorUid, _id or createdAt is refused,
// because those come from the verified token and from the server, never from the client.
export const CreatePostSchema = z
  .object({
    caption: z.string().trim().min(1).max(CAPTION_MAX),
    // The id of a file the user uploaded to Cloudinary. The API looks the file up there and takes the URL from the answer:
    // a link written by the client is never stored.
    publicId: z.string().min(1).max(200),
    // made by the browser for each submit: a double click or a retry returns the post that was already made, never a second one
    clientRequestId: z.uuid().optional(),
  })
  .strict();
export type CreatePost = z.infer<typeof CreatePostSchema>;

// Newest first; for equal times the larger id first, so the order is total and stable.
export function compareNewestFirst(a: Post, b: Post): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  if (a._id === b._id) return 0;
  return a._id < b._id ? 1 : -1;
}

// Merge posts into a feed: one card per _id (the newer copy wins), newest first. Pure; used for the first page, for
// real-time events and for the post the user just created, so the three paths cannot disagree.
export function mergePosts(current: readonly Post[], incoming: readonly Post[]): Post[] {
  const byId = new Map<string, Post>();
  for (const post of current) byId.set(post._id, post);
  for (const post of incoming) byId.set(post._id, post);
  return [...byId.values()].sort(compareNewestFirst);
}
