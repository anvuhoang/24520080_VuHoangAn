// client/src/components/ChatWorkspace.jsx
import { useCallback, useId, useState } from 'react';
import { ACTION_TYPES } from '../context/appReducer.js';
import { useAppDispatch, useAppState } from '../context/AppProvider.jsx';
import { useRealtimeRoom } from '../hooks/useRealtimeRoom.js';
import { useWebMcpChatTools } from '../hooks/useWebMcpChatTools.js';
import { signInWithModularGoogle } from '../lib/firebase.js';
import styles from './ChatWorkspace.module.css';

const ROOMS = Object.freeze([
  { id: 'appeal-hub', label: 'Community Appeal Hub (#JusticeForHimassTanVuu)' },
  { id: 'hen-ho-tactical', label: 'Hẹn Hò Nhưng Không Yêu (Tactical Room)' }
]);

export default function ChatWorkspace({ createRealtimeClient, onPostMessage }) {
  const { activeRoom, messages, user } = useAppState();
  const dispatch = useAppDispatch();
  const [draft, setDraft] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const inputId = useId();

  useRealtimeRoom(activeRoom, { createClient: createRealtimeClient });

  const dispatchMessage = useCallback(
    async ({ roomId = activeRoom, messageContent, authorTag } = {}) => {
      const text = String(messageContent || '').trim();
      if (!text) return null;

      if (typeof onPostMessage === 'function') {
        const saved = await onPostMessage({ roomId, text, authorTag });
        if (saved) {
          dispatch({ type: ACTION_TYPES.APPEND_MESSAGE, payload: saved });
          return saved;
        }
      }

      const localMsg = {
        _id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `msg-${Date.now()}`,
        roomId,
        senderUid: user?.uid || 'local-supporter',
        senderName: authorTag || user?.name || 'Supporter',
        role: authorTag === 'WebMCP Agent' ? 'agent' : 'supporter',
        text,
        createdAt: new Date().toISOString()
      };
      dispatch({ type: ACTION_TYPES.APPEND_MESSAGE, payload: localMsg });
      return localMsg;
    },
    [activeRoom, dispatch, onPostMessage, user]
  );

  useWebMcpChatTools(dispatchMessage);

  const handleSignIn = async () => {
    const signedIn = await signInWithModularGoogle();
    dispatch({ type: ACTION_TYPES.SET_USER, payload: signedIn });
    setStatusNotice(`Signed in as ${signedIn.name}`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    await dispatchMessage({ roomId: activeRoom, messageContent: trimmed });
    setDraft('');
    setStatusNotice('Message sent');
  };

  return (
    <section className={styles.workspace} aria-labelledby="chat-heading">
      <header className={styles.header}>
        <h2 id="chat-heading" className={styles.heading}>
          Real-Time Agentic Chat Workspace
        </h2>
        <button
          type="button"
          className={styles.drawerToggle}
          aria-expanded={drawerOpen}
          aria-controls="room-drawer"
          onClick={() => setDrawerOpen((prev) => !prev)}
        >
          {drawerOpen ? 'Hide Rooms' : 'Rooms'}
        </button>
        <button type="button" className={styles.authBtn} onClick={handleSignIn}>
          {user ? `Signed in: ${user.name}` : 'Sign in (Firebase v10+)'}
        </button>
      </header>

      <section className={styles.body}>
        <nav
          id="room-drawer"
          className={styles.drawer}
          aria-expanded={drawerOpen}
          aria-label="Chat rooms"
        >
          <ul className={styles.roomList}>
            {ROOMS.map((room) => (
              <li key={room.id}>
                <button
                  type="button"
                  className={styles.roomBtn}
                  aria-current={activeRoom === room.id ? 'true' : undefined}
                  onClick={() => {
                    dispatch({ type: ACTION_TYPES.SET_ROOM, payload: room.id });
                    setDrawerOpen(false);
                  }}
                >
                  {room.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section className={styles.feedPanel} aria-label="Active room messages">
          <ol className={styles.messageList} aria-live="polite">
            {messages.length === 0 ? (
              <li className={styles.emptyState}>
                No messages in {activeRoom} yet. Send a message or invoke WebMCP sendSupportMessage.
              </li>
            ) : (
              messages.map((msg) => (
                <li key={msg._id} className={styles.bubble}>
                  <strong className={styles.sender}>{msg.senderName}</strong>
                  <p className={styles.msgText}>{msg.text}</p>
                </li>
              ))
            )}
          </ol>

          <form className={styles.composer} onSubmit={handleSubmit}>
            <label htmlFor={inputId} className={styles.label}>
              Appeal or tactical message
            </label>
            <input
              id={inputId}
              type="text"
              className={styles.input}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write support message..."
              maxLength={500}
            />
            <button type="submit" className={styles.sendBtn}>
              Send
            </button>
          </form>

          <output className={styles.status} role="status" aria-live="polite">
            {statusNotice}
          </output>
        </section>
      </section>
    </section>
  );
}
