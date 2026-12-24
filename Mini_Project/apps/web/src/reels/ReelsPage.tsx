// apps/web/src/reels/ReelsPage.tsx — Handcam POV reels, newest first, with the upload form.
import { useCallback } from 'react';
import type { Reel } from '@s3t/contracts/reel';
import { useSession } from '../session/SessionContext.tsx';
import { useHubDispatch, useHubState } from '../state/HubContext.tsx';
import { useLoader } from '../state/useLoader.ts';
import ReelPlayer from './ReelPlayer.tsx';
import ReelUploadForm from './ReelUploadForm.tsx';
import { useReelUpload } from './useReelUpload.ts';
import ui from '../Ui.module.css';

export default function ReelsPage() {
  const { reels } = useHubState();
  const dispatch = useHubDispatch();
  const { user, canSignIn, openSignIn } = useSession();
  const { status, error, retry } = useLoader('reels');
  const onCreated = useCallback((reel: Reel) => dispatch({ type: 'reel/added', reel }), [dispatch]);
  const upload = useReelUpload(user, onCreated);
  return (
    <div className={ui.page}>
      <h1>Handcam reels</h1>
      <ReelUploadForm user={user} canSignIn={canSignIn} onSignIn={openSignIn} state={upload.state} onPublish={upload.publish} onRetry={upload.retry} onCancel={upload.cancel} />
      {status === 'loading' && reels.length === 0 ? (
        <p role="status" aria-busy="true">
          Loading the reels…
        </p>
      ) : null}
      {status === 'error' ? (
        <p className={ui.error} role="alert">
          {error}{' '}
          <button type="button" className={ui.button} onClick={retry}>
            Try again
          </button>
        </p>
      ) : null}
      {status === 'success' && reels.length === 0 ? <p className={ui.muted}>No reels yet.</p> : null}
      <ul className={ui.list}>
        {reels.map((reel) => (
          <li key={reel._id}>
            <ReelPlayer reel={reel} />
          </li>
        ))}
      </ul>
    </div>
  );
}
