// Homework/Hw_4/api/src/models.ts — Mongoose 8. Async/await only; no callbacks, no deprecated connect flags.
import mongoose from 'mongoose';
import { CAPTION_MAX, USERNAME_MAX, type Post as PostDto } from '@hw4/contracts/post';

const postSchema = new mongoose.Schema(
  {
    authorUid: { type: String, required: true, index: true, maxlength: 128 },
    username: { type: String, required: true, trim: true, maxlength: USERNAME_MAX },
    caption: { type: String, required: true, trim: true, maxlength: CAPTION_MAX },
    mediaUrl: { type: String, required: true, maxlength: 2048 },
    // the Cloudinary file this post shows; one file can be published once
    publicId: { type: String, required: true, unique: true, maxlength: 200 },
  },
  { timestamps: true, versionKey: false }
);

// The feed reads newest first; _id breaks ties so a page boundary never repeats or skips a post.
postSchema.index({ createdAt: -1, _id: -1 });

const createPostModel = () => mongoose.model('Post', postSchema);
// Re-use the compiled model when the module is loaded twice (test watchers); one type either way.
export const Post = (mongoose.models['Post'] as ReturnType<typeof createPostModel> | undefined) ?? createPostModel();
export type PostModel = typeof Post;

interface PostDocLike {
  _id: unknown;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date | string;
}

// The one shape that leaves the API (and goes to Pusher): no __v, no updatedAt, dates as ISO strings.
export function toPostDto(doc: PostDocLike): PostDto {
  return {
    _id: String(doc._id),
    authorUid: doc.authorUid,
    username: doc.username,
    caption: doc.caption,
    mediaUrl: doc.mediaUrl,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}
