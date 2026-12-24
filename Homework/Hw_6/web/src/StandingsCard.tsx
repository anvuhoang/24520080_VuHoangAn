// Homework/Hw_6/web/src/StandingsCard.tsx — the table, and how far the club is from the team second from the bottom.
import { useId } from 'react';
import { CLUB, rankTable, relegationGap, type StandingRow } from '@hw6/contracts/football';
import styles from './Tracker.module.css';

export function describeGap(gap: ReturnType<typeof relegationGap>): string {
  if (!gap) return 'The table is too small to show the relegation line.';
  if (gap.isRival) return `${CLUB} is second from the bottom.`;
  const points = Math.abs(gap.delta);
  const unit = points === 1 ? 'point' : 'points';
  if (gap.delta === 0) return `Level on points with ${gap.rival}, second from the bottom.`;
  return gap.delta > 0 ? `${points} ${unit} above ${gap.rival}, second from the bottom.` : `${points} ${unit} below ${gap.rival}, second from the bottom.`;
}

export default function StandingsCard({ standings }: { standings: readonly StandingRow[] }) {
  const titleId = useId();
  const ranked = rankTable(standings);
  const gap = relegationGap(standings);
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId}>Standings</h2>
      <p className={styles.muted} role="status" aria-live="polite">
        {describeGap(gap)}
      </p>
      <table className={styles.table}>
        <caption>Ranked by points, goal difference, goals scored</caption>
        <thead>
          <tr>
            <th scope="col" className={styles.num}>
              #
            </th>
            <th scope="col">Team</th>
            <th scope="col" className={styles.num}>
              P
            </th>
            <th scope="col" className={styles.num}>
              GD
            </th>
            <th scope="col" className={styles.num}>
              Pts
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((row, index) => (
            <tr key={row.team} className={row.team === CLUB ? styles.us : undefined}>
              <td className={styles.num}>{index + 1}</td>
              <th scope="row">{row.team}</th>
              <td className={styles.num}>{row.played}</td>
              <td className={styles.num}>{row.goalsFor - row.goalsAgainst}</td>
              <td className={styles.num}>{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
