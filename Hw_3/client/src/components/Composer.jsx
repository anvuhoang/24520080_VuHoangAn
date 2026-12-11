import { useRef, useState } from 'react';

export default function Composer({ roomTitle, onSend }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  // one id per message, kept for a retry, so that the server stores it once
  const draft = useRef(null);

  async function submit(event) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || sending) return;
    if (draft.current?.text !== clean) draft.current = { text: clean, clientId: crypto.randomUUID() };
    setSending(true);
    setError('');
    try {
      await onSend(draft.current);
      draft.current = null;
      setText('');
    } catch (failure) {
      setError(`Not sent: ${failure.message}`);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="composer" onSubmit={submit}>
      <label htmlFor="message">Message to {roomTitle}</label>
      <p className="composer-row">
        <input id="message" value={text} maxLength={500} autoComplete="off" onChange={(event) => setText(event.target.value)} />
        <button type="submit" className="chat-send-btn primary" aria-disabled={sending}>
          Send
        </button>
      </p>
      {error ? <p role="alert">{error}</p> : null}
    </form>
  );
}
