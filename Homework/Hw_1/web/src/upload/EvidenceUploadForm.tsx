// Homework/Hw_1/web/src/upload/EvidenceUploadForm.tsx — the evidence form: a native <form onSubmit> with labelled fields. Pressing
// Publish hands the file to the optimistic publisher and clears the form at once; progress, cancel and retry are on the card.
import { useId, useRef, useState, type FormEvent } from 'react';
import { ALLOWED_MIME_TYPES } from '@hw1/contracts/media';
import { CAPTION_MAX } from '@hw1/contracts/post';
import type { SessionUser } from '../auth/authClient.ts';
import { fileProblem } from './uploadEvidence.ts';
import styles from './EvidenceUploadForm.module.css';

interface EvidenceUploadFormProps {
  user: SessionUser | null;
  canSignIn: boolean;
  onSignIn: () => void;
  onPublish: (file: File, caption: string) => void;
  message: string;
}

export default function EvidenceUploadForm({ user, canSignIn, onSignIn, onPublish, message }: EvidenceUploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // The file that was just handed over. A second click that arrives before React has cleared the form must not publish it twice.
  const handedOver = useRef<File | null>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const fileId = useId();
  const captionId = useId();

  const problem = fileProblem(file);
  const fileError = file !== null || submitted ? problem : null;
  const captionError = submitted && caption.trim() === '' ? 'Describe what the image shows.' : null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (!user) return;
    if (!file || problem) {
      fileRef.current?.focus();
      return;
    }
    if (caption.trim() === '') {
      captionRef.current?.focus();
      return;
    }
    if (handedOver.current === file) return;
    handedOver.current = file;
    onPublish(file, caption.trim());
    setFile(null);
    setCaption('');
    setSubmitted(false);
    if (fileRef.current) fileRef.current.value = ''; // so the same file can be chosen again
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.title}>
        Submit evidence
      </h2>

      {!user ? (
        <p className={styles.note}>
          {canSignIn ? 'Sign in to submit evidence.' : 'Signing in is not configured on this build.'}{' '}
          {canSignIn ? (
            <button type="button" className={styles.primary} onClick={onSignIn}>
              Sign in to submit
            </button>
          ) : null}
        </p>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <label className={styles.label} htmlFor={fileId}>
            Image (JPEG, PNG or WebP, at most 5 MB)
          </label>
          <input
            ref={fileRef}
            id={fileId}
            className={styles.file}
            type="file"
            accept={ALLOWED_MIME_TYPES.join(',')}
            aria-invalid={fileError ? true : false}
            aria-describedby={`${fileId}-error`}
            onChange={(event) => {
              handedOver.current = null;
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          <p id={`${fileId}-error`} className={styles.error}>
            {fileError}
          </p>

          <label className={styles.label} htmlFor={captionId}>
            Description
          </label>
          <textarea
            ref={captionRef}
            id={captionId}
            className={styles.textarea}
            rows={3}
            maxLength={CAPTION_MAX}
            value={caption}
            aria-invalid={captionError ? true : false}
            aria-describedby={`${captionId}-error`}
            onChange={(event) => setCaption(event.target.value)}
          />
          <p id={`${captionId}-error`} className={styles.error}>
            {captionError}
          </p>

          <button type="submit" className={styles.primary}>
            Publish evidence
          </button>
        </form>
      )}

      <p className={styles.status} role="status">
        {message}
      </p>
    </section>
  );
}
