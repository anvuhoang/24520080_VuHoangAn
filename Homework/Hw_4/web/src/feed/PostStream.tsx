// Homework/Hw_4/web/src/feed/PostStream.tsx — the list of evidence with its loading, empty and error states.
import { useId } from 'react';
import type { Feed } from './useFeed.ts';
import PendingCard from '../upload/PendingCard.tsx';
import type { PendingItem } from '../upload/usePendingEvidence.ts';
import PostCard from './PostCard.tsx';
import styles from './PostStream.module.css';

interface PostStreamProps extends Pick<Feed, 'status' | 'posts' | 'error' | 'retry'> {
  pending?: PendingItem[];
  onRetryUpload?: (id: string) => void;
  onCancelUpload?: (id: string) => void;
  onDismissUpload?: (id: string) => void;
}

const nothing = () => {};

export default function PostStream({ status, posts, error, retry, pending = [], onRetryUpload = nothing, onCancelUpload = nothing, onDismissUpload = nothing }: PostStreamProps) {
  const titleId = useId();
  return (
    <section className={styles.stream} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        Community evidence
      </h2>

      {status === 'loading' ? (
        <p className={styles.note} role="status" aria-busy="true">
          Loading the evidence…
        </p>
      ) : null}

      {status === 'error' ? (
        <p className={styles.error} role="alert">
          {error}{' '}
          <button type="button" className={styles.retry} onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}

      {status === 'success' && posts.length === 0 && pending.length === 0 ? <p className={styles.note}>No evidence has been submitted yet.</p> : null}

      {posts.length > 0 || pending.length > 0 ? (
        <ul className={styles.list}>
          {pending.map((item) => (
            <li key={item.id}>
              <PendingCard item={item} onRetry={onRetryUpload} onCancel={onCancelUpload} onDismiss={onDismissUpload} />
            </li>
          ))}
          {posts.map((post, index) => (
            <li key={post._id}>
              <PostCard post={post} eager={index === 0} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
