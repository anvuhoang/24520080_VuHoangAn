// apps/web/src/tracker/TrackerPage.tsx — Man Dan FC: the losing streak, the gap to the team second from the bottom, and the
// fans' reactions. The standings are DERIVED while rendering from the baseline and the matches, so a live `match.inserted`
// event changes every number with no extra state and no request.
import { useId } from 'react';
import { CLUB, buildStandings } from '@s3t/contracts/football';
import { postReaction } from '../api/client.ts';
import { useSession } from '../session/SessionContext.tsx';
import { useHubDispatch, useHubState } from '../state/HubContext.tsx';
import { useLoader } from '../state/useLoader.ts';
import ReactionForm from './ReactionForm.tsx';
import ReactionStories, { latestMatch } from './ReactionStories.tsx';
import StandingsCard from './StandingsCard.tsx';
import StreakCard from './StreakCard.tsx';
import styles from './Tracker.module.css';

export default function TrackerPage() {
  const formTitle = useId();
  const { tracker } = useHubState();
  const dispatch = useHubDispatch();
  const { user, canSignIn, openSignIn } = useSession();
  const { status, error, retry } = useLoader('tracker');
  const match = tracker ? latestMatch(tracker.matches) : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>{CLUB} · streak tracker</h1>
        <p>A fictional club. Numbers update the moment a result is recorded.</p>
      </header>
      {!tracker ? (
        status === 'error' ? (
          <p className={styles.error} role="alert">
            {error}{' '}
            <button type="button" className={styles.button} onClick={retry}>
              Try again
            </button>
          </p>
        ) : (
          <p className={styles.muted} role="status" aria-busy="true">
            Loading the latest numbers…
          </p>
        )
      ) : (
        <>
          <div className={styles.grid}>
            <StreakCard matches={tracker.matches} />
            <StandingsCard standings={buildStandings(tracker.baseline, tracker.matches)} />
          </div>
          <ReactionStories matches={tracker.matches} reactions={tracker.reactions} />
          {match && (
            <section className={styles.card} aria-labelledby={formTitle}>
              <h2 id={formTitle}>Add your reaction</h2>
              {user ? (
                <ReactionForm
                  matchId={match.id}
                  send={async (input) => {
                    const reaction = await postReaction(await user.getIdToken(), input);
                    dispatch({ type: 'reaction/added', reaction });
                  }}
                />
              ) : (
                <p className={styles.muted}>
                  {canSignIn ? 'Sign in to react.' : 'Signing in is not configured on this build.'}{' '}
                  {canSignIn ? (
                    <button type="button" className={styles.button} onClick={openSignIn}>
                      Sign in to react
                    </button>
                  ) : null}
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
