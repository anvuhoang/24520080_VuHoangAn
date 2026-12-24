// Homework/Hw_1/web/src/feed/PostCard.tsx — one piece of evidence. Like, Verify and Share are real <button>s. The visible text of a
// toggle does not change when it is pressed (aria-pressed says it), and each aria-label starts with the visible text.
import { useState, type SyntheticEvent } from 'react';
import type { Post } from '@hw1/contracts/post';
import styles from './PostCard.module.css';

const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const FALLBACK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'%3E%3Crect width='4' height='3' fill='%231b2640'/%3E%3C/svg%3E";

// a missing file shows a plain box; the marker stops a loop if the fallback itself failed
function swapToFallback(event: SyntheticEvent<HTMLImageElement>) {
  const image = event.currentTarget;
  if (image.dataset['fallback'] === 'used') return;
  image.dataset['fallback'] = 'used';
  image.src = FALLBACK;
}

async function shareLink(url: string): Promise<string> {
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ url });
      return 'Shared.';
    }
    await navigator.clipboard.writeText(url);
    return 'Link copied.';
  } catch {
    return 'The link could not be shared.';
  }
}

export default function PostCard({ post, eager = false }: { post: Post; eager?: boolean }) {
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);
  const [shared, setShared] = useState('');
  const date = `${when.format(new Date(post.createdAt))} UTC`;

  return (
    <article id={`post-${post._id}`} className={styles.card} aria-labelledby={`post-${post._id}-author`}>
      <header className={styles.header}>
        <h3 id={`post-${post._id}-author`} className={styles.author}>
          {post.username}
        </h3>
        <time className={styles.time} dateTime={post.createdAt}>
          {date}
        </time>
      </header>
      <img className={styles.media} src={post.mediaUrl} alt={post.caption} width={800} height={600} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={swapToFallback} />
      <p className={styles.caption}>{post.caption}</p>
      {verified ? <p className={styles.badge}>Marked as verified by you</p> : null}
      <p className={styles.actions}>
        <button type="button" className={styles.action} aria-pressed={liked} aria-label={`Like evidence by ${post.username}`} onClick={() => setLiked((v) => !v)}>
          Like
        </button>
        <button type="button" className={styles.action} aria-pressed={verified} aria-label={`Verify evidence by ${post.username}`} onClick={() => setVerified((v) => !v)}>
          Verify
        </button>
        <button type="button" className={styles.action} aria-label={`Share evidence by ${post.username}`} onClick={async () => setShared(await shareLink(post.mediaUrl))}>
          Share
        </button>
        <small className={styles.shared} role="status">
          {shared}
        </small>
      </p>
    </article>
  );
}
