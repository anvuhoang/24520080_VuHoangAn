// Homework/Hw_1/web/src/feed/StoriesStrip.tsx — the newest item of each contributor. Derived from the feed on every render, so a
// real-time post updates it with no extra state and no extra request.
import { useId } from 'react';
import type { Post } from '@hw1/contracts/post';
import styles from './StoriesStrip.module.css';

export interface Story {
  authorUid: string;
  username: string;
  postId: string;
  mediaUrl: string;
}

// posts are newest first, so the first one seen for an author is their latest
export function storiesFrom(posts: readonly Post[]): Story[] {
  const seen = new Map<string, Story>();
  for (const post of posts) {
    if (!seen.has(post.authorUid)) seen.set(post.authorUid, { authorUid: post.authorUid, username: post.username, postId: post._id, mediaUrl: post.mediaUrl });
  }
  return [...seen.values()];
}

export default function StoriesStrip({ posts }: { posts: readonly Post[] }) {
  const titleId = useId();
  const stories = storiesFrom(posts);
  if (stories.length === 0) return null;
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        Latest from contributors
      </h2>
      <ul className={styles.strip}>
        {stories.map((story) => (
          <li key={story.authorUid}>
            <a className={styles.story} href={`#post-${story.postId}`}>
              <img className={styles.thumb} src={story.mediaUrl} alt="" width={64} height={64} />
              {story.username}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
