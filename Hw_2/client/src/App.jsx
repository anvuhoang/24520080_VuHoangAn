import { useCallback, useRef, useState } from 'react';
import { useWebMcpTools } from './agent/useWebMcpTools.js';
import { api as realApi } from './api/evidenceApi.js';
import AppealPanel from './components/AppealPanel.jsx';
import ChatStream from './components/ChatStream.jsx';
import ConsentDialog from './components/ConsentDialog.jsx';
import EvidencePanel from './components/EvidencePanel.jsx';
import ToolConsole from './components/ToolConsole.jsx';
import { useConsent, useLoaded } from './hooks.js';
import styles from './App.module.css';

export default function App({ api = realApi }) {
  const reels = useLoaded(api.reels);
  const chat = useLoaded(api.chat);
  const [selected, setSelected] = useState('reel-001');
  const [drafts, setDrafts] = useState([]);
  const nextId = useRef(0);
  const { question, requestConsent, answer } = useConsent();
  const stage = useCallback((draft) => {
    const id = ++nextId.current;
    setDrafts((list) => [{ ...draft, id }, ...list]);
  }, []);
  const { tools, available } = useWebMcpTools({ api, requestConsent, stage });

  return (
    <main className={styles.page}>
      <header>
        <h1 className={styles.title}>Evidence Copilot · #JusticeForHimassTanVuu</h1>
        <p className={styles.muted}>
          Illustrative course data, not a record of real events. For people and browser agents:{' '}
          <a href="/llms.txt">llms.txt</a>
        </p>
        {reels.status === 'error' ? <p role="alert">The clips could not be loaded: {reels.error}</p> : null}
        <nav className={styles.picker} aria-label="Clips">
          {(reels.data ?? []).map((reel) => (
            <button key={reel.id} type="button" aria-pressed={selected === reel.id} onClick={() => setSelected(reel.id)}>
              {reel.title}
            </button>
          ))}
        </nav>
      </header>

      <section className={styles.grid} aria-label="Workspace">
        <EvidencePanel key={selected} api={api} reelId={selected} />
        <AppealPanel
          api={api}
          reelId={selected}
          requestConsent={requestConsent}
          stage={stage}
          drafts={drafts}
          onRemove={(id) => setDrafts((list) => list.filter((draft) => draft.id !== id))}
        />
        <ChatStream chat={chat} />
        <ToolConsole tools={tools} available={available} />
      </section>

      {question ? <ConsentDialog draft={question} onAnswer={answer} /> : null}
    </main>
  );
}
