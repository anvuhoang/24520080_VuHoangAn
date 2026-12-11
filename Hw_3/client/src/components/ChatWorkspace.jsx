import { useRef } from 'react';
import { useRealtimeClient } from '../hooks/useRealtimeClient.js';
import { useRealtimeRoom } from '../hooks/useRealtimeRoom.js';
import { ROOMS } from '../rooms.js';
import { useChatDispatch, useChatState } from '../state/ChatProvider.jsx';
import Composer from './Composer.jsx';
import MessageList from './MessageList.jsx';
import '../styles/ChatWorkspace.css';

const STATUS = { connected: 'Live', connecting: 'Connecting…' };

export default function ChatWorkspace({ user, api, createRealtime }) {
  const { roomId, drawerOpen, connection, messages, loadErrors } = useChatState();
  const dispatch = useChatDispatch();
  const toggle = useRef(null);
  const client = useRealtimeClient(createRealtime);
  useRealtimeRoom({ client, api, roomId });
  const room = ROOMS.find((entry) => entry.id === roomId);

  const send = async (message) => {
    const sent = await api.send(roomId, message);
    dispatch({ type: 'messagesReceived', roomId, messages: [sent] });
  };

  const closeOnEscape = (event) => {
    if (event.key !== 'Escape' || !drawerOpen) return;
    dispatch({ type: 'drawerToggled', open: false });
    toggle.current.focus();
  };

  return (
    <section className="chat-workspace-container" aria-label="Chat workspace" onKeyDown={closeOnEscape}>
      <section className="chat-grid" aria-label="Rooms and messages">
        <button
          ref={toggle}
          type="button"
          className="drawer-toggle"
          aria-expanded={drawerOpen}
          aria-controls="room-drawer"
          onClick={() => dispatch({ type: 'drawerToggled' })}
        >
          Rooms
        </button>
        <nav id="room-drawer" className="chat-drawer" data-open={drawerOpen} aria-label="Rooms">
          <ul>
            {ROOMS.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-current={entry.id === roomId ? 'true' : undefined}
                  onClick={() => dispatch({ type: 'roomSelected', roomId: entry.id })}
                >
                  <strong>{entry.title}</strong>
                  <small>{entry.topic}</small>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <section className="chat-room" aria-labelledby="room-title">
          <header>
            <h2 id="room-title">{room.title}</h2>
            <p role="status" className="muted">
              {STATUS[connection] ?? 'Offline: new messages appear when the connection returns.'}
            </p>
          </header>
          {loadErrors[roomId] ? <p role="alert">Could not load the messages: {loadErrors[roomId]}</p> : null}
          <MessageList key={`log-${roomId}`} messages={messages[roomId]} uid={user.uid} label={`Messages of ${room.title}`} />
          <Composer key={`composer-${roomId}`} roomTitle={room.title} onSend={send} />
        </section>
      </section>
    </section>
  );
}
