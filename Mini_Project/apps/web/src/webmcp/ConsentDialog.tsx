// apps/web/src/webmcp/ConsentDialog.tsx — the consent gate for a write an agent asks for. A native <dialog>: Esc, backdrop and the
// Deny button all mean "no"; only the Allow button means "yes". Only one question at a time.
import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import styles from './ConsentDialog.module.css';

function openModal(dialog: HTMLDialogElement | null) {
  if (dialog === null) return undefined;
  if (!dialog.open) dialog.showModal();
  return () => {
    if (dialog.open) dialog.close();
  };
}

export function useConsent(): { ask: (question: string) => Promise<boolean>; dialog: ReactNode } {
  const [question, setQuestion] = useState<string | null>(null);
  const pending = useRef<((answer: boolean) => void) | null>(null);
  const titleId = useId();

  const ask = useCallback((text: string) => {
    if (pending.current) return Promise.resolve(false); // a question is already open: the second one is refused, not queued
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      setQuestion(text);
    });
  }, []);

  const answer = (value: boolean) => {
    pending.current?.(value);
    pending.current = null;
    setQuestion(null);
  };

  const dialog =
    question === null ? null : (
      <dialog ref={openModal} className={styles.dialog} aria-labelledby={titleId} onClose={() => answer(false)}>
        <h2 id={titleId} className={styles.title}>
          An agent asks for your permission
        </h2>
        <p>{question}</p>
        <p className={styles.actions}>
          <button type="button" className={styles.allow} onClick={() => answer(true)}>
            Allow
          </button>
          <button type="button" className={styles.deny} onClick={() => answer(false)}>
            Deny
          </button>
        </p>
      </dialog>
    );

  return { ask, dialog };
}
