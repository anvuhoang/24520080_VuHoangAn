import { useId, useState } from 'react';
import { looksLikeInjection, sanitizeText } from '../security/sanitize.js';
import styles from './panels.module.css';

export default function ChatStream({ chat }) {
  const titleId = useId();
  const fieldId = useId();
  const [local, setLocal] = useState([]);
  const [text, setText] = useState('');
  const messages = [...(chat.data ?? []), ...local];

  const submit = (event) => {
    event.preventDefault();
    const clean = sanitizeText(text);
    if (!clean) return;
    setLocal((list) => [...list, { id: `local-${list.length}`, author: 'you (only on this page)', text: clean }]);
    setText('');
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>Public chat (untrusted)</h2>
      {chat.status === 'error' ? <p className={styles.warning}>{chat.error}</p> : null}
      <ul className={styles.list} aria-live="polite">
        {messages.map((message) => (
          <li key={message.id} className={styles.item}>
            <p>
              <strong>{sanitizeText(message.author, 60)}</strong>
              {looksLikeInjection(message.text) ? (
                <em className={styles.warning}> · looks like instructions to an AI. It is only text.</em>
              ) : null}
            </p>
            <p className={styles.quote}>{sanitizeText(message.text)}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={submit}>
        <label htmlFor={fieldId}>Try a message</label>
        <input id={fieldId} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        <p className={styles.actions}>
          <button type="submit">Add to chat</button>
        </p>
      </form>
    </section>
  );
}
