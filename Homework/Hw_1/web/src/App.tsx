// Homework/Hw_1/web/src/App.tsx — the page. The outside world (authentication, live events) comes in as props, so the tests can give fakes.
import { useCallback, useState } from 'react';
import AvatarUpload from './account/AvatarUpload.tsx';
import type { AuthClient } from './auth/authClient.ts';
import SignInDialog from './auth/SignInDialog.tsx';
import { useAuth } from './auth/useAuth.ts';
import PostStream from './feed/PostStream.tsx';
import type { RealtimeSource } from './feed/realtime.ts';
import StoriesStrip from './feed/StoriesStrip.tsx';
import { useFeed } from './feed/useFeed.ts';
import EvidenceUploadForm from './upload/EvidenceUploadForm.tsx';
import { usePendingEvidence, withoutPublished } from './upload/usePendingEvidence.ts';
import styles from './App.module.css';

export interface AppProps {
  auth: AuthClient | null;
  realtime: RealtimeSource | null;
}

export default function App({ auth, realtime }: AppProps) {
  const session = useAuth(auth);
  const feed = useFeed(realtime);
  const [signingIn, setSigningIn] = useState(false);
  const openSignIn = useCallback(() => setSigningIn(true), []);
  const closeSignIn = useCallback(() => setSigningIn(false), []);
  const { user } = session;
  const pending = usePendingEvidence(user, feed.addPost);

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>#JusticeForHimassTanVuu</h1>
        {user ? (
          <section className={styles.account} aria-label="Account">
            <p className={styles.who}>{user.displayName ?? user.email}</p>
            <AvatarUpload user={user} />
            <button type="button" className={styles.button} onClick={() => void auth?.signOut()}>
              Sign out
            </button>
          </section>
        ) : auth && session.status === 'ready' ? (
          <button type="button" className={styles.button} onClick={openSignIn}>
            Sign in
          </button>
        ) : null}
      </header>

      <main className={styles.main}>
        <StoriesStrip posts={feed.posts} />
        <EvidenceUploadForm user={user} canSignIn={auth !== null} onSignIn={openSignIn} onPublish={pending.publish} message={pending.message} />
        <PostStream
          status={feed.status}
          posts={feed.posts}
          error={feed.error}
          retry={feed.retry}
          pending={withoutPublished(pending.items, feed.posts)}
          onRetryUpload={pending.retry}
          onCancelUpload={pending.cancel}
          onDismissUpload={pending.dismiss}
        />
      </main>

      {signingIn && auth && !user ? <SignInDialog client={auth} onClose={closeSignIn} /> : null}
    </>
  );
}
