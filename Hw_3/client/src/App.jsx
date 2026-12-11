import { useEffect, useState } from 'react';
import ChatWorkspace from './components/ChatWorkspace.jsx';
import SignIn from './components/SignIn.jsx';
import { ChatProvider } from './state/ChatProvider.jsx';

export default function App({ services, missing = [] }) {
  return (
    <main>
      <h1>S3T Rooms</h1>
      {services ? (
        <Session services={services} />
      ) : (
        <section className="card" aria-labelledby="setup-title">
          <h2 id="setup-title">Not configured</h2>
          <p>Set these variables in client/.env and build again: {missing.join(', ')}.</p>
        </section>
      )}
    </main>
  );
}

function Session({ services: { auth, api, createRealtime } }) {
  const [user, setUser] = useState(undefined); // undefined: not known yet

  useEffect(() => auth.onChange(setUser), [auth]);

  if (user === undefined) return <p role="status">Checking your sign-in…</p>;
  if (user === null) return <SignIn onSignIn={auth.signIn} />;
  return (
    <>
      <header className="session">
        <p>Signed in as {user.name}</p>
        <button type="button" onClick={auth.signOut}>
          Sign out
        </button>
      </header>
      {/* a new account starts with an empty state */}
      <ChatProvider key={user.uid}>
        <ChatWorkspace user={user} api={api} createRealtime={createRealtime} />
      </ChatProvider>
    </>
  );
}
