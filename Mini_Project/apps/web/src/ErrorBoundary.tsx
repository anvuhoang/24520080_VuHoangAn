// apps/web/src/ErrorBoundary.tsx — a render error in one page must not leave a white screen. The boundary shows a message the
// person can act on, hands the error to `onError` (Sentry, when configured) and offers a way back. Class component: React has no
// hook for this.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import styles from './Ui.module.css';

interface Props {
  children: ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
}

export default class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className={styles.card} role="alert">
        <h2>Something went wrong</h2>
        <p className={styles.muted}>This page failed to show. The problem was reported. Reload to try again.</p>
        <button type="button" className={styles.primary} onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    );
  }
}
