import styles from './CaseTimeline.module.css';

export default function CaseTimeline({ caseFile }) {
  return (
    <details className={styles.case}>
      <summary className={styles.summary}>Case timeline (ban date {caseFile.banDate})</summary>
      <ol className={styles.list}>
        {caseFile.timeline.map((entry) => (
          <li key={entry.date}>
            <time dateTime={entry.date}>{entry.date}</time> — {entry.label}
          </li>
        ))}
      </ol>
    </details>
  );
}
