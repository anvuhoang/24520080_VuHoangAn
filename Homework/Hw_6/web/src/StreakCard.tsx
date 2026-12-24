// Homework/Hw_6/web/src/StreakCard.tsx — the live losing streak. The numbers are derived while rendering from the matches;
// a polite live region tells a screen-reader user when it changes.
import { useId } from 'react';
import { longestLosingStreak, losingStreak, newestFirst, resultOf, type Match } from '@hw6/contracts/football';
import styles from './Tracker.module.css';

const FORM_LENGTH = 5;

export default function StreakCard({ matches }: { matches: readonly Match[] }) {
  const titleId = useId();
  const streak = losingStreak(matches);
  const worst = longestLosingStreak(matches);
  const form = newestFirst(matches).slice(0, FORM_LENGTH).map(resultOf).join(' ');
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId}>Consecutive defeats</h2>
      <p className={`${styles.big} ${streak > 0 ? styles.bad : styles.good}`} role="status" aria-live="polite" aria-atomic="true">
        <span aria-hidden="true">{streak}</span>
        <span className={styles.hidden}>
          {streak === 0 ? 'No current losing streak' : `${streak} defeat${streak === 1 ? '' : 's'} in a row`}
        </span>
      </p>
      <p className={styles.muted}>{matches.length === 0 ? 'No matches yet.' : `Latest results, newest first: ${form}`}</p>
      <p className={styles.muted}>Worst run this season: {worst}</p>
    </section>
  );
}
