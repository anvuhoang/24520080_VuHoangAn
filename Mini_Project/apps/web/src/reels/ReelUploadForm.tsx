// apps/web/src/reels/ReelUploadForm.tsx — the reel form: a video (MP4, WebM or MOV, at most 50 MB), a caption and an optional
// telemetry file (JSON). The telemetry is parsed with the shared schema before anything is uploaded.
import { useId, useRef, useState, type FormEvent } from 'react';
import { ALLOWED_VIDEO_MIME_TYPES } from '@s3t/contracts/media';
import { CAPTION_MAX } from '@s3t/contracts/post';
import { TelemetrySchema, type TelemetryPoint } from '@s3t/contracts/reel';
import type { SessionUser } from '../auth/authClient.ts';
import { fileProblem } from '../upload/uploadEvidence.ts';
import ui from '../Ui.module.css';
import type { ReelUploadState } from './useReelUpload.ts';

const MAX_TELEMETRY_BYTES = 100_000;

// null: no file; otherwise the points, or a sentence a person can act on
export async function readTelemetry(file: File | null): Promise<TelemetryPoint[] | string | null> {
  if (!file) return null;
  if (file.size > MAX_TELEMETRY_BYTES) return 'The telemetry file is at most 100 KB.';
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    return 'The telemetry file is not valid JSON.';
  }
  const parsed = TelemetrySchema.safeParse(json);
  return parsed.success ? parsed.data : 'The telemetry must be a list of {t, x, y} samples in time order (x and y from -1 to 1, at most 600).';
}

interface Props {
  user: SessionUser | null;
  canSignIn: boolean;
  onSignIn: () => void;
  state: ReelUploadState;
  onPublish: (file: File, caption: string, telemetry: TelemetryPoint[] | undefined) => void;
  onRetry: () => void;
  onCancel: () => void;
}

export default function ReelUploadForm({ user, canSignIn, onSignIn, state, onPublish, onRetry, onCancel }: Props) {
  const [video, setVideo] = useState<File | null>(null);
  const [telemetryFile, setTelemetryFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const telemetryRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const videoId = useId();
  const captionId = useId();
  const telemetryId = useId();

  const problem = fileProblem(video, 'video');
  const videoError = video !== null || submitted ? problem : null;
  const captionError = submitted && caption.trim() === '' ? 'Describe what the reel shows.' : null;
  const sending = state.status === 'sending';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!user || sending) return;
    if (!video || problem) return void videoRef.current?.focus();
    if (caption.trim() === '') return;
    const telemetry = await readTelemetry(telemetryFile);
    if (typeof telemetry === 'string') {
      setTelemetryError(telemetry);
      telemetryRef.current?.focus();
      return;
    }
    setTelemetryError(null);
    onPublish(video, caption.trim(), telemetry ?? undefined);
    setVideo(null);
    setTelemetryFile(null);
    setCaption('');
    setSubmitted(false);
    if (videoRef.current) videoRef.current.value = '';
    if (telemetryRef.current) telemetryRef.current.value = '';
  }

  return (
    <section className={ui.card} aria-labelledby={titleId}>
      <h2 id={titleId}>Publish a reel</h2>
      {!user ? (
        <p className={ui.muted}>
          {canSignIn ? 'Sign in to publish a reel.' : 'Signing in is not configured on this build.'}{' '}
          {canSignIn ? (
            <button type="button" className={ui.primary} onClick={onSignIn}>
              Sign in to publish
            </button>
          ) : null}
        </p>
      ) : (
        <form className={ui.card} onSubmit={(event) => void submit(event)} noValidate>
          <label className={ui.label} htmlFor={videoId}>
            Video (MP4, WebM or MOV, at most 50 MB)
          </label>
          <input ref={videoRef} id={videoId} className={ui.input} type="file" accept={ALLOWED_VIDEO_MIME_TYPES.join(',')} aria-invalid={videoError ? true : false} aria-describedby={`${videoId}-error`} onChange={(event) => setVideo(event.target.files?.[0] ?? null)} />
          <p id={`${videoId}-error`} className={ui.error}>
            {videoError}
          </p>

          <label className={ui.label} htmlFor={captionId}>
            Description
          </label>
          <textarea id={captionId} className={ui.input} rows={3} maxLength={CAPTION_MAX} value={caption} aria-invalid={captionError ? true : false} aria-describedby={`${captionId}-error`} onChange={(event) => setCaption(event.target.value)} />
          <p id={`${captionId}-error`} className={ui.error}>
            {captionError}
          </p>

          <label className={ui.label} htmlFor={telemetryId}>
            Recoil telemetry (optional JSON file)
          </label>
          <input ref={telemetryRef} id={telemetryId} className={ui.input} type="file" accept="application/json,.json" aria-invalid={telemetryError ? true : false} aria-describedby={`${telemetryId}-error`} onChange={(event) => setTelemetryFile(event.target.files?.[0] ?? null)} />
          <p id={`${telemetryId}-error`} className={ui.error}>
            {telemetryError}
          </p>

          <button type="submit" className={ui.primary} aria-disabled={sending}>
            Publish reel
          </button>
          {sending ? (
            <p>
              <progress value={state.progress} max={1} aria-label="Upload progress" />{' '}
              <button type="button" className={ui.button} onClick={onCancel}>
                Cancel upload
              </button>
            </p>
          ) : null}
          {state.status === 'failed' ? (
            <button type="button" className={ui.button} onClick={onRetry}>
              Retry upload
            </button>
          ) : null}
        </form>
      )}
      <p className={ui.muted} role="status">
        {state.message}
      </p>
    </section>
  );
}
