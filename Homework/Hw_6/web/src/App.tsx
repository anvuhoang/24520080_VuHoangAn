// Homework/Hw_6/web/src/App.tsx — the page. State arrives over one live connection; everything on screen is derived from it.
import { useId } from 'react';
import { CLUB } from '@hw6/contracts/football';
import { postReaction } from './api.ts';
import ReactionForm from './ReactionForm.tsx';
import ReactionStories, { latestMatch } from './ReactionStories.tsx';
import StandingsCard from './StandingsCard.tsx';
import StreakCard from './StreakCard.tsx';
import styles from './Tracker.module.css';
import { useLiveState, type Source } from './useLiveState.ts';

const LABEL = { connecting: 'Connecting…', live: 'Live', offline: 'Offline: reconnecting…' } as const;

export default function App({ open }: { open?: () => Source }) {
  const formTitle = useId();
  const { state, connection } = useLiveState(open);
  const match = state ? latestMatch(state.matches) : undefined;
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>{CLUB} · streak tracker</h1>
        <p>A fictional club. Numbers update the moment a result is recorded.</p>
        <p className={styles.status} role="status">
          {LABEL[connection]}
        </p>
      </header>
      {!state ? (
        <p className={styles.muted}>{connection === 'offline' ? 'Cannot reach the server yet.' : 'Loading the latest numbers…'}</p>
      ) : (
        <>
          <div className={styles.grid}>
            <StreakCard matches={state.matches} />
            <StandingsCard standings={state.standings} />
          </div>
          <ReactionStories matches={state.matches} reactions={state.reactions} />
          {match && (
            <section className={styles.card} aria-labelledby={formTitle}>
              <h2 id={formTitle}>Add your reaction</h2>
              <ReactionForm matchId={match.id} send={(input) => postReaction(input)} />
            </section>
          )}
        </>
      )}
    </main>
  );
}
