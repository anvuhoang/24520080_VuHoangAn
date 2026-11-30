// client/src/App.jsx
import { ACTION_TYPES } from './context/appReducer.js';
import { AppProvider, useAppDispatch, useAppState } from './context/AppProvider.jsx';
import { useEvidenceMcp } from './hooks/useEvidenceMcp.js';
import ThemeToggle from './components/ThemeToggle.jsx';
import EvidenceGrid from './components/EvidenceGrid.jsx';
import ReelsFeed from './components/ReelsFeed.jsx';
import ChatWorkspace from './components/ChatWorkspace.jsx';
import styles from './App.module.css';

const TABS = Object.freeze([
  { id: 'evidence', label: 'Evidence Grid (Ex 0.2)' },
  { id: 'reels', label: '60fps Reels (Ex 1.1)' },
  { id: 'chat', label: 'Real-Time & WebMCP (Ex 2–3)' }
]);

function HubShell() {
  const { activeTab, evidenceList } = useAppState();
  const dispatch = useAppDispatch();

  useEvidenceMcp(evidenceList);

  return (
    <main className={styles.page}>
      <header className={styles.topBar}>
        <hgroup className={styles.titleGroup}>
          <h1 className={styles.title}>#JusticeForHimassTanVuu Hub</h1>
          <p className={styles.subtitle}>
            Lab 5 · Pure useReducer, Split Context, 60fps Reels, Change Streams &amp; WebMCP
          </p>
        </hgroup>

        <nav className={styles.navRow} aria-label="Workspace navigation">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={styles.tabBtn}
              aria-pressed={activeTab === tab.id}
              onClick={() =>
                dispatch({ type: ACTION_TYPES.SET_TAB, payload: tab.id })
              }
            >
              {tab.label}
            </button>
          ))}
          <ThemeToggle />
        </nav>
      </header>

      {activeTab === 'evidence' && <EvidenceGrid />}
      {activeTab === 'reels' && <ReelsFeed />}
      {activeTab === 'chat' && <ChatWorkspace />}
    </main>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HubShell />
    </AppProvider>
  );
}
