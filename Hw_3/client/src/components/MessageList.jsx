import { useEffect, useRef } from 'react';

const time = (value) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function MessageList({ messages, uid, label }) {
  const scroller = useRef(null);
  const nearEnd = useRef(true);
  const lastId = messages.at(-1)?._id;

  // follow new messages only when the reader is already at the end
  useEffect(() => {
    const element = scroller.current;
    if (element && nearEnd.current) element.scrollTop = element.scrollHeight;
  }, [lastId]);

  const onScroll = () => {
    const { scrollTop, scrollHeight, clientHeight } = scroller.current;
    nearEnd.current = scrollHeight - scrollTop - clientHeight < 80;
  };

  return (
    // focusable so that the keyboard can scroll it
    <section ref={scroller} className="chat-log" aria-label={label} tabIndex={0} onScroll={onScroll}>
      {messages.length === 0 ? <p className="muted">No messages yet.</p> : null}
      <ol aria-live="polite" aria-relevant="additions">
        {messages.map((message) => (
          <li key={message._id} className={message.senderUid === uid ? 'chat-bubble chat-bubble-own' : 'chat-bubble'}>
            <p className="chat-meta">
              <strong>{message.senderUid === uid ? 'You' : message.senderName}</strong>{' '}
              <time dateTime={message.createdAt}>{time(message.createdAt)}</time>
            </p>
            <p className="chat-text">{message.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
