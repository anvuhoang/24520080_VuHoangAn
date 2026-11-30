// client/src/components/EvidenceGrid.jsx
import { useMemo } from 'react';
import { ACTION_TYPES } from '../context/appReducer.js';
import { useAppDispatch, useAppState } from '../context/AppProvider.jsx';
import { deriveVisibleEvidence } from '../utils/pagination.js';
import EvidenceCard from './EvidenceCard.jsx';
import styles from './EvidenceGrid.module.css';

const FILTER_OPTIONS = Object.freeze([
  { id: '', label: 'All Players' },
  { id: 'Himass', label: 'Himass' },
  { id: 'TanVuu', label: 'TanVuu' }
]);

export default function EvidenceGrid({ onEndorse }) {
  const { evidenceList, filterTag, currentPage, pageSize } = useAppState();
  const dispatch = useAppDispatch();

  const { filtered, totalPages, safePage, visibleItems } = useMemo(
    () =>
      deriveVisibleEvidence({
        clips: evidenceList,
        filterTag,
        currentPage,
        pageSize
      }),
    [evidenceList, filterTag, currentPage, pageSize]
  );

  const handleEndorse = (id) => {
    if (typeof onEndorse === 'function') {
      onEndorse(id);
    } else {
      dispatch({ type: ACTION_TYPES.ENDORSE_REEL, payload: { id } });
    }
  };

  return (
    <section className={styles.container} aria-labelledby="evidence-heading">
      <header className={styles.toolbar}>
        <h2 id="evidence-heading" className={styles.heading}>
          #JusticeForHimassTanVuu Evidence Archive ({filtered.length})
        </h2>
        <nav className={styles.filters} aria-label="Filter evidence by player">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id || 'all'}
              type="button"
              className={styles.filterBtn}
              aria-pressed={filterTag === opt.id}
              onClick={() =>
                dispatch({ type: ACTION_TYPES.SET_FILTER, payload: opt.id })
              }
            >
              {opt.label}
            </button>
          ))}
        </nav>
      </header>

      <ul className={styles.grid}>
        {visibleItems.map((clip) => (
          <li key={clip._id} className={styles.item}>
            <EvidenceCard clip={clip} onEndorse={handleEndorse} />
          </li>
        ))}
      </ul>

      <nav className={styles.pagination} aria-label="Evidence pagination">
        <button
          type="button"
          className={styles.pageBtn}
          disabled={safePage <= 1}
          onClick={() =>
            dispatch({ type: ACTION_TYPES.SET_PAGE, payload: safePage - 1 })
          }
        >
          Previous
        </button>
        <output className={styles.pageStatus}>
          Page {safePage} of {totalPages}
        </output>
        <button
          type="button"
          className={styles.pageBtn}
          disabled={safePage >= totalPages}
          onClick={() =>
            dispatch({ type: ACTION_TYPES.SET_PAGE, payload: safePage + 1 })
          }
        >
          Next
        </button>
      </nav>
    </section>
  );
}
