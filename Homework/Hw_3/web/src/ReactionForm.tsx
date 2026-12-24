// Homework/Hw_3/web/src/ReactionForm.tsx — post a reaction to the latest match. Validation is the shared schema, run when the form
// is submitted (derived while rendering the result of that submit), not an effect.
import { useId, useState, type FormEvent } from 'react';
import { REACTIONS, ReactionInputSchema, type Reaction, type ReactionInput } from '@hw3/contracts/football';
import { ApiError } from './api.ts';
import styles from './Tracker.module.css';

type Errors = Partial<Record<'author' | 'text', string>>;

export default function ReactionForm({ matchId, send }: { matchId: number; send: (input: ReactionInput) => Promise<Reaction> }) {
  const ids = { author: useId(), text: useId(), emoji: useId(), status: useId() };
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [length, setLength] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = ReactionInputSchema.safeParse({ matchId, author: data.get('author'), text: data.get('text'), emoji: data.get('emoji') });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === 'author' || key === 'text') && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setFailure('');
    setSending(true);
    try {
      await send(parsed.data);
      form.reset();
      setLength(0);
    } catch (error) {
      setFailure(error instanceof ApiError ? error.message : 'Could not send. Try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
      <div className={styles.field}>
        <label htmlFor={ids.author}>Your name</label>
        <input id={ids.author} name="author" className={styles.input} maxLength={30} autoComplete="nickname" aria-invalid={errors.author ? true : undefined} aria-describedby={errors.author ? `${ids.author}-error` : undefined} />
        {errors.author && (
          <p id={`${ids.author}-error`} className={styles.error}>
            {errors.author}
          </p>
        )}
      </div>
      <fieldset className={styles.choices} aria-labelledby={`${ids.emoji}-legend`}>
        <legend id={`${ids.emoji}-legend`}>How do you feel?</legend>
        {REACTIONS.map((emoji, index) => (
          <label key={emoji} className={styles.choice}>
            <input type="radio" name="emoji" value={emoji} defaultChecked={index === 0} aria-label={['Angry', 'Sad', 'Frustrated', 'Hopeful', 'Laughing'][index] ?? emoji} />
            <span aria-hidden="true">{emoji}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.field}>
        <label htmlFor={ids.text}>Your reaction ({length}/140)</label>
        <textarea id={ids.text} name="text" className={styles.input} rows={3} maxLength={140} onChange={(event) => setLength(event.currentTarget.value.length)} aria-invalid={errors.text ? true : undefined} aria-describedby={errors.text ? `${ids.text}-error` : undefined} />
        {errors.text && (
          <p id={`${ids.text}-error`} className={styles.error}>
            {errors.text}
          </p>
        )}
      </div>
      <button type="submit" className={styles.button} disabled={sending}>
        {sending ? 'Sending…' : 'Post reaction'}
      </button>
      <p id={ids.status} className={styles.error} role="alert">
        {failure}
      </p>
    </form>
  );
}
