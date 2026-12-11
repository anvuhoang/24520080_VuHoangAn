import { useId } from 'react';
import styles from './panels.module.css';

function openModal(dialog) {
  if (!dialog) return undefined;
  if (!dialog.open) dialog.showModal();
  return () => dialog.open && dialog.close();
}

export default function ConsentDialog({ draft, onAnswer }) {
  const titleId = useId();
  return (
    <dialog
      ref={openModal}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onAnswer(false);
      }}
    >
      <h2 id={titleId}>Create this appeal draft?</h2>
      <p>
        Requested by <strong>{draft.source === 'agent' ? 'a browser agent' : 'you'}</strong> for {draft.reelId}. It stays in
        this page; nothing is sent.
      </p>
      {draft.flagged ? <p className={styles.warning}>Careful: this text reads like instructions to an AI.</p> : null}
      <blockquote className={styles.quote}>{draft.statement}</blockquote>
      <p className={styles.actions}>
        {/* the safe answer has the focus first */}
        <button type="button" autoFocus onClick={() => onAnswer(false)}>
          Cancel
        </button>
        <button type="button" onClick={() => onAnswer(true)}>
          Create draft
        </button>
      </p>
    </dialog>
  );
}
