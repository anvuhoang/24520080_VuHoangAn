import { useState } from 'react';

export default function SignIn({ onSignIn }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    setError('');
    try {
      await onSignIn();
    } catch (failure) {
      if (failure?.code !== 'auth/popup-closed-by-user') setError('Sign-in did not work. Allow the popup and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="signin-title">
      <h2 id="signin-title">Join the rooms</h2>
      <p>Messages carry the name of your Google account. Nothing is posted until you press Send.</p>
      <button type="button" className="primary" onClick={signIn} disabled={busy}>
        Sign in with Google
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
