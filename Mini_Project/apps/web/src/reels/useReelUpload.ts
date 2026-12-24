// apps/web/src/reels/useReelUpload.ts — publish a reel: sign, upload the video straight to Cloudinary (with progress, cancel and
// retry), then record it. The request id is made once per attempt and kept until the API accepted it, so a retry after a lost
// answer returns the reel that was already made instead of a second one.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Reel, TelemetryPoint } from '@s3t/contracts/reel';
import type { SessionUser } from '../auth/authClient.ts';
import { uploadReel } from '../upload/uploadEvidence.ts';

export interface ReelUploadState {
  status: 'idle' | 'sending' | 'failed';
  progress: number;
  message: string;
}

export function useReelUpload(user: SessionUser | null, onCreated: (reel: Reel) => void) {
  const [state, setState] = useState<ReelUploadState>({ status: 'idle', progress: 0, message: '' });
  const requestId = useRef<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const attempt = useRef<{ file: File; caption: string; telemetry: TelemetryPoint[] | undefined } | null>(null);

  const run = useCallback(async () => {
    const current = attempt.current;
    if (!current || !user) return;
    requestId.current ??= crypto.randomUUID();
    const abort = new AbortController();
    controller.current = abort;
    setState({ status: 'sending', progress: 0, message: 'Uploading the reel…' });
    try {
      const reel = await uploadReel({
        file: current.file,
        caption: current.caption,
        clientRequestId: requestId.current,
        ...(current.telemetry ? { telemetry: current.telemetry } : {}),
        getToken: () => user.getIdToken(),
        onProgress: (progress) => setState((s) => (s.status === 'sending' ? { ...s, progress } : s)),
        signal: abort.signal,
      });
      requestId.current = null;
      attempt.current = null;
      onCreated(reel);
      setState({ status: 'idle', progress: 0, message: 'Reel published.' });
    } catch (error) {
      if (abort.signal.aborted) {
        requestId.current = null;
        attempt.current = null;
        setState({ status: 'idle', progress: 0, message: 'Upload cancelled.' });
      } else {
        setState({ status: 'failed', progress: 0, message: `Not published: ${(error as Error).message}` });
      }
    } finally {
      controller.current = null;
    }
  }, [user, onCreated]);

  const publish = useCallback(
    (file: File, caption: string, telemetry: TelemetryPoint[] | undefined) => {
      if (controller.current) return; // one upload at a time: a second click does nothing
      requestId.current = null;
      attempt.current = { file, caption, telemetry };
      void run();
    },
    [run]
  );
  const retry = useCallback(() => {
    if (!controller.current) void run();
  }, [run]);
  const cancel = useCallback(() => controller.current?.abort(), []);

  // leaving the page aborts the upload that is still running
  useEffect(() => () => controller.current?.abort(), []);

  return { state, publish, retry, cancel };
}
