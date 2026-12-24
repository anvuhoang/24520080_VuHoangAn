// Homework/Hw_1/web/src/upload/PendingCard.tsx — the optimistic card of a post that is not confirmed yet. While it is sending it
// shows real progress and a Cancel button; when it failed it says why and offers Retry and Dismiss.
import type { PendingItem } from './usePendingEvidence.ts';
import styles from './PendingCard.module.css';

interface PendingCardProps {
  item: PendingItem;
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  onDismiss: (id: string) => void;
}

export default function PendingCard({ item, onRetry, onCancel, onDismiss }: PendingCardProps) {
  const percent = Math.round(item.progress * 100);
  const failed = item.status === 'failed';
  return (
    <article className={styles.card} aria-busy={!failed} aria-label={failed ? `Not published: ${item.caption}` : `Publishing: ${item.caption}`}>
      <img className={styles.media} src={item.previewUrl} alt="" width={800} height={600} />
      <p className={styles.caption}>{item.caption}</p>
      {failed ? (
        <>
          <p className={styles.error} role="alert">
            {item.error}
          </p>
          <p className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => onRetry(item.id)}>
              Retry
            </button>
            <button type="button" className={styles.secondary} onClick={() => onDismiss(item.id)}>
              Dismiss
            </button>
          </p>
        </>
      ) : (
        <p className={styles.actions}>
          <progress className={styles.progress} max={100} value={percent} aria-label={`Upload progress: ${item.caption}`} />
          <output>{percent}%</output>
          <button type="button" className={styles.secondary} onClick={() => onCancel(item.id)}>
            Cancel upload
          </button>
        </p>
      )}
    </article>
  );
}
