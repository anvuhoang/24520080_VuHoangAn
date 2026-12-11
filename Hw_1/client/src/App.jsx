import { useState } from 'react';
import { fetchCase, fetchReels } from './api/reelsApi.js';
import CaseTimeline from './components/CaseTimeline.jsx';
import FilterBar from './components/FilterBar.jsx';
import ReelCard from './components/ReelCard.jsx';
import { useAsync } from './hooks/useAsync.js';
import { ALL, filterReels } from './utils/filterReels.js';
import { zoneDelta } from './utils/telemetry.js';
import styles from './App.module.css';

export default function App() {
  const reels = useAsync(fetchReels);
  const caseFile = useAsync(fetchCase);
  const [filters, setFilters] = useState({ player: ALL, stage: ALL });

  const all = reels.data ?? [];
  const visible = filterReels(all, filters); // derived on every render: no second copy of the list, no effect

  const markSigned = (id, endorsements) =>
    reels.update((list) => list.map((reel) => (reel._id === id ? { ...reel, endorsements, signedByMe: true } : reel)));

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <h1 className={styles.title}>#JusticeForHimassTanVuu · Telemetry Reels</h1>
        {caseFile.data ? (
          <>
            <p className={styles.disclaimer}>{caseFile.data.disclaimer}</p>
            <CaseTimeline caseFile={caseFile.data} />
          </>
        ) : null}
        <FilterBar filters={filters} onChange={setFilters} />
        <p className={styles.count} role="status">
          {reels.status === 'ready' ? `${visible.length} of ${all.length} clips` : ''}
        </p>
      </header>

      {reels.status === 'loading' ? <p className={styles.note}>Loading clips…</p> : null}
      {reels.status === 'error' ? (
        <p className={styles.note} role="alert">
          The clips could not be loaded: {reels.error}{' '}
          <button type="button" onClick={reels.retry}>
            Try again
          </button>
        </p>
      ) : null}
      {reels.status === 'ready' && visible.length === 0 ? <p className={styles.note}>No clip matches these filters.</p> : null}

      {visible.length > 0 ? (
        // a scrollable region must be reachable by keyboard, or its content cannot be scrolled without a mouse
        <section className={styles.feed} aria-label="Reels" tabIndex={0}>
          {visible.map((reel) => (
            <ReelCard key={reel._id} reel={reel} delta={zoneDelta(reel, all)} onSigned={markSigned} />
          ))}
        </section>
      ) : null}
    </main>
  );
}
