// Exercise/Ex_0/src/upload/EvidenceUploadForm.tsx — the evidence form: a native <form onSubmit>, labelled fields, a real
// progress bar for the upload to storage, and a way to cancel it.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ALLOWED_MIME_TYPES } from '@lab6/contracts/media';
import { CAPTION_MAX, type Post } from '@lab6/contracts/post';
import type { SessionUser } from '../auth/authClient.ts';
import { fileProblem, uploadEvidence } from './uploadEvidence.ts';
import styles from './EvidenceUploadForm.module.css';

interface EvidenceUploadFormProps {
  user: SessionUser | null;
  canSignIn: boolean;
  onSignIn: () => void;
  onCreated: (post: Post) => void;
}

export default function EvidenceUploadForm({ user, canSignIn, onSignIn, onCreated }: EvidenceUploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [progress, setProgress] = useState<number | null>(null); // null: nothing is being sent
  const [message, setMessage] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const fileId = useId();
  const captionId = useId();

  // leaving the page aborts an upload that is still running
  useEffect(() => () => abortRef.current?.abort(), []);

  const problem = fileProblem(file);
  const fileError = file !== null || submitted ? problem : null;
  const captionError = submitted && caption.trim() === '' ? 'Describe what the image shows.' : null;
  const sending = progress !== null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    setMessage('');
    if (!user || abortRef.current) return; // one upload at a time: the ref is set before React renders again
    if (!file || problem) {
      fileRef.current?.focus();
      return;
    }
    if (caption.trim() === '') {
      captionRef.current?.focus();
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    try {
      const post = await uploadEvidence({
        file,
        caption: caption.trim(),
        getToken: () => user.getIdToken(),
        onProgress: setProgress,
        signal: controller.signal,
      });
      onCreated(post);
      setFile(null);
      setCaption('');
      setSubmitted(false);
      if (fileRef.current) fileRef.current.value = ''; // so the same file can be chosen again
      setMessage('Evidence published.');
    } catch (error) {
      setMessage(controller.signal.aborted ? 'Upload cancelled.' : `Not published: ${(error as Error).message}`);
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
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
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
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

          {sending ? (
            <p className={styles.progressRow}>
              <progress className={styles.progress} max={100} value={Math.round(progress * 100)} aria-label="Upload progress" />
              <output>{Math.round(progress * 100)}%</output>
              <button type="button" className={styles.secondary} onClick={() => abortRef.current?.abort()}>
                Cancel upload
              </button>
            </p>
          ) : null}

          <button type="submit" className={styles.primary} aria-disabled={sending}>
            {sending ? 'Publishing…' : 'Publish evidence'}
          </button>
        </form>
      )}

      <p className={styles.status} role="status">
        {message}
      </p>
    </section>
  );
}
