// Exercise/Ex_0/src/feed/PostStream.tsx — the list of evidence with its loading, empty and error states.
import { useId } from 'react';
import type { Feed } from './useFeed.ts';
import PostCard from './PostCard.tsx';
import styles from './PostStream.module.css';

export default function PostStream({ status, posts, error, retry }: Pick<Feed, 'status' | 'posts' | 'error' | 'retry'>) {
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

      {status === 'success' && posts.length === 0 ? <p className={styles.note}>No evidence has been submitted yet.</p> : null}

      {posts.length > 0 ? (
        <ul className={styles.list}>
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
