// Homework/Hw_4/web/src/auth/SignInDialog.tsx — a native <dialog> with a native form. Fields have labels made with useId, errors are
// derived from the values with the shared Zod schema, and the browser gives the focus trap, Esc and the return of focus.
import { useId, useRef, useState, type FormEvent } from 'react';
import { credentialErrors } from '@hw4/contracts/auth';
import { describeAuthError, type AuthClient } from './authClient.ts';
import styles from './SignInDialog.module.css';

interface SignInDialogProps {
  client: AuthClient;
  onClose: () => void;
}

type Mode = 'signIn' | 'signUp';

// A stable ref callback: opens the dialog when it enters the page and closes it when it leaves
function openModal(dialog: HTMLDialogElement | null) {
  if (dialog === null) return undefined;
  if (!dialog.open) dialog.showModal();
  return () => {
    if (dialog.open) dialog.close();
  };
}

export default function SignInDialog({ client, onClose }: SignInDialogProps) {
  const [mode, setMode] = useState<Mode>('signIn');
  const [values, setValues] = useState({ email: '', password: '' });
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const busyRef = useRef(false);
  const titleId = useId();
  const emailId = useId();
  const passwordId = useId();

  const errors = credentialErrors(values);
  const emailError = submitted ? errors.email : undefined;
  const passwordError = submitted ? errors.password : undefined;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    setFailure('');
    if (busyRef.current) return;
    if (errors.email || errors.password) {
      const field = errors.email ? emailId : passwordId;
      document.getElementById(field)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      await (mode === 'signIn' ? client.signIn(values.email, values.password) : client.signUp(values.email, values.password));
      onClose();
    } catch (error) {
      setFailure(describeAuthError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={openModal}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <h2 id={titleId} className={styles.title}>
          {mode === 'signIn' ? 'Sign in' : 'Create an account'}
        </h2>

        <label className={styles.label} htmlFor={emailId}>
          Email
        </label>
        <input
          id={emailId}
          className={styles.input}
          type="email"
          autoComplete="email"
          value={values.email}
          aria-invalid={emailError ? true : false}
          aria-describedby={emailError ? `${emailId}-error` : undefined}
          onChange={(event) => setValues((v) => ({ ...v, email: event.target.value }))}
        />
        <p id={`${emailId}-error`} className={styles.error}>
          {emailError}
        </p>

        <label className={styles.label} htmlFor={passwordId}>
          Password
        </label>
        <input
          id={passwordId}
          className={styles.input}
          type="password"
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          value={values.password}
          aria-invalid={passwordError ? true : false}
          aria-describedby={passwordError ? `${passwordId}-error` : undefined}
          onChange={(event) => setValues((v) => ({ ...v, password: event.target.value }))}
        />
        <p id={`${passwordId}-error`} className={styles.error}>
          {passwordError}
        </p>

        <p className={styles.failure} role="alert">
          {failure}
        </p>

        <button type="submit" className={styles.primary} aria-disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signIn' ? 'Sign in' : 'Create account'}
        </button>
        <button type="button" className={styles.link} onClick={() => setMode(mode === 'signIn' ? 'signUp' : 'signIn')}>
          {mode === 'signIn' ? 'No account yet? Create one' : 'Have an account? Sign in'}
        </button>
        <button type="button" className={styles.secondary} onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
          Cancel
        </button>
      </form>
    </dialog>
  );
}
