// client/src/components/EvidenceCard.jsx
import styles from './EvidenceCard.module.css';

export default function EvidenceCard({ clip = {}, onEndorse }) {
  const {
    _id = '',
    title = 'Untitled clip',
    playerTag = 'Unknown',
    stage = 'Review',
    fps = 60,
    verticalRecoilDeg = 0,
    syncOffsetMs = 0,
    endorsements = 0
  } = clip;

  const badgeState =
    fps >= 59.4 ? 'NOMINAL' : fps >= 55 ? 'MARGINAL' : 'DESYNC';

  return (
    <article className={styles.card} aria-labelledby={`clip-title-${_id}`}>
      <header className={styles.header}>
        <h3 id={`clip-title-${_id}`} className={styles.title}>
          {title}
        </h3>
        <p className={styles.badge} data-status={badgeState}>
          {playerTag} · {stage} · {badgeState}
        </p>
      </header>
      <dl className={styles.metrics}>
        <dt>FPS</dt>
        <dd>{fps.toFixed(1)}</dd>
        <dt>Vertical Recoil</dt>
        <dd>{verticalRecoilDeg}°</dd>
        <dt>Sync Offset</dt>
        <dd>{syncOffsetMs} ms</dd>
        <dt>Endorsements</dt>
        <dd>{endorsements}</dd>
      </dl>
      {typeof onEndorse === 'function' && (
        <button
          type="button"
          className={styles.endorseBtn}
          onClick={() => onEndorse(_id)}
        >
          Endorse Evidence ({endorsements})
        </button>
      )}
    </article>
  );
}
