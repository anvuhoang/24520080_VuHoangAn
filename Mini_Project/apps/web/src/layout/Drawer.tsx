// apps/web/src/layout/Drawer.tsx — a sliding drawer made of a native <dialog>: the browser gives the focus trap, Esc, the inert
// page behind it and the return of focus. It slides in from the edge; a click on the backdrop closes it.
import { useId, type ReactNode } from 'react';
import styles from './Drawer.module.css';

// A stable ref callback: opens the dialog when it enters the page and closes it when it leaves.
function openModal(dialog: HTMLDialogElement | null) {
  if (dialog === null) return undefined;
  if (!dialog.open) dialog.showModal();
  // the <dialog> element itself is hit only by the backdrop: its content fills the rest. (A listener, not a JSX onClick:
  // the click is a mouse convenience; the keyboard has the Close button and Esc.)
  const closeOnBackdrop = (event: MouseEvent) => {
    if (event.target === dialog) dialog.close();
  };
  dialog.addEventListener('click', closeOnBackdrop);
  return () => {
    dialog.removeEventListener('click', closeOnBackdrop);
    if (dialog.open) dialog.close();
  };
}

export default function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  return (
    <dialog
      ref={openModal}
      className={styles.drawer}
      aria-labelledby={titleId}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
    >
      <div className={styles.content}>
        <div className={styles.bar}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
