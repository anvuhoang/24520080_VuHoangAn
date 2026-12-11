import { useId, useState } from 'react';
import { draftAppeal } from '../agent/actions.js';
import styles from './panels.module.css';

export default function AppealPanel({ api, reelId, requestConsent, stage, drafts, onRemove }) {
  const titleId = useId();
  const fieldId = useId();
  const [statement, setStatement] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    try {
      await draftAppeal({ api, requestConsent, stage }, { reelId, statement }, { source: 'user' });
      setStatement('');
      setMessage('Draft created.');
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>Appeal drafts</h2>
      <form onSubmit={submit} noValidate>
        <label htmlFor={fieldId}>Your statement about {reelId}</label>
        <textarea id={fieldId} rows={3} maxLength={500} value={statement} onChange={(e) => setStatement(e.target.value)} />
        <p className={styles.actions}>
          <button type="submit">Draft appeal</button>
        </p>
      </form>
      <p role="status">{message}</p>
      {drafts.length === 0 ? (
        <p className={styles.muted}>No draft yet.</p>
      ) : (
        <ul className={styles.list}>
          {drafts.map((draft) => (
            <li key={draft.id} className={styles.item}>
              <p>
                <strong>{draft.reelId}</strong> · by {draft.source === 'agent' ? 'agent' : 'you'}
                {draft.flagged ? <em className={styles.warning}> · reads like instructions to an AI</em> : null}
              </p>
              <blockquote className={styles.quote}>{draft.statement}</blockquote>
              <p className={styles.muted}>
                {draft.telemetry.fps} fps · recoil {draft.telemetry.verticalRecoilDeg}° · flagged{' '}
                {draft.timeline.secondsFromRecordingToFlag} s after recording
              </p>
              <button type="button" onClick={() => onRemove(draft.id)}>
                Discard draft
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
