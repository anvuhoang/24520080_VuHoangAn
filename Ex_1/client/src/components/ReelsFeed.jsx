// client/src/components/ReelsFeed.jsx
import { useState } from 'react';
import { ACTION_TYPES } from '../context/appReducer.js';
import { useAppDispatch, useAppState } from '../context/AppProvider.jsx';
import ReelCard from './ReelCard.jsx';
import styles from './Reels.module.css';

export default function ReelsFeed({ apiBase = '/api/v2/reels' }) {
  const { evidenceList } = useAppState();
  const dispatch = useAppDispatch();
  const [notice, setNotice] = useState('');

  const handleEndorse = async (id) => {
    dispatch({ type: ACTION_TYPES.ENDORSE_REEL, payload: { id } });
    try {
      const res = await fetch(`${apiBase}/${id}/endorse`, { method: 'PATCH' });
      if (res.ok) {
        const updated = await res.json();
        dispatch({
          type: ACTION_TYPES.ENDORSE_REEL,
          payload: { id, endorsements: updated.endorsements }
        });
        setNotice(`Endorsed ${updated.title || id}`);
      }
    } catch {
      setNotice('Recorded local endorsement (offline preview mode).');
    }
  };

  return (
    <section className={styles.feedSection} aria-labelledby="reels-heading">
      <header className={styles.feedHeader}>
        <h2 id="reels-heading" className={styles.feedHeading}>
          60fps Handcam POV Reels
        </h2>
        <output className={styles.notice} role="status" aria-live="polite">
          {notice}
        </output>
      </header>

      <section className={styles.snapContainer} aria-label="Vertical handcam reels feed">
        {evidenceList.map((clip) => (
          <ReelCard key={clip._id} clip={clip} onEndorse={handleEndorse} />
        ))}
      </section>
    </section>
  );
}
