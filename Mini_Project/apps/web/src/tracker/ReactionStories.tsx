// apps/web/src/tracker/ReactionStories.tsx — fan reactions to the latest match, newest first, as a scrollable strip.
import { useId } from 'react';
import { newestFirst, resultOf, type Match, type Reaction } from '@s3t/contracts/football';
import styles from './Tracker.module.css';

const WORDS = { W: 'won', D: 'drew', L: 'lost' } as const;

export function latestMatch(matches: readonly Match[]): Match | undefined {
  return newestFirst(matches)[0];
}

export default function ReactionStories({ matches, reactions }: { matches: readonly Match[]; reactions: readonly Reaction[] }) {
  const titleId = useId();
  const match = latestMatch(matches);
  if (!match) return null;
  const stories = reactions.filter((reaction) => reaction.matchId === match.id).sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <h2 id={titleId}>Fan reactions</h2>
      <p className={styles.muted}>
        After {match.home ? 'home' : 'away'} match against {match.opponent}: {WORDS[resultOf(match)]} {match.goalsFor}–{match.goalsAgainst}.
      </p>
      {stories.length === 0 ? (
        <p className={styles.muted}>Be the first to react.</p>
      ) : (
        <ul className={styles.strip}>
          {stories.map((story) => (
            <li key={story.id} className={styles.story}>
              <span className={styles.emoji} role="img" aria-label="reaction">
                {story.emoji}
              </span>
              <p>{story.text}</p>
              <p className={styles.who}>{story.author}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
