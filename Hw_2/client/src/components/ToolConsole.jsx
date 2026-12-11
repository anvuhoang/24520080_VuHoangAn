import { useId, useState } from 'react';
import styles from './panels.module.css';

const EXAMPLES = {
  queryEvidenceTelemetry: { reelId: 'reel-001' },
  compareBanTimeline: { reelId: 'reel-001' },
  draftCommunityAppeal: { reelId: 'reel-001', statement: 'Please review the flag against this clip.', claimed: { fps: 60 } }
};

// Calls exactly the functions that are registered for agents, so they can be tried in a browser without WebMCP.
export default function ToolConsole({ tools, available }) {
  const titleId = useId();
  const nameId = useId();
  const argsId = useId();
  const [name, setName] = useState(tools[0].name);
  const [args, setArgs] = useState(JSON.stringify(EXAMPLES[tools[0].name]));
  const [answer, setAnswer] = useState('');
  const tool = tools.find((entry) => entry.name === name);

  const choose = (event) => {
    setName(event.target.value);
    setArgs(JSON.stringify(EXAMPLES[event.target.value]));
    setAnswer('');
  };

  const run = async (event) => {
    event.preventDefault();
    setAnswer('Running…');
    try {
      const result = await tool.execute(JSON.parse(args), { signal: new AbortController().signal });
      setAnswer(JSON.stringify(result, null, 2));
    } catch (error) {
      setAnswer(`Error: ${error.message}`); // the arguments were not JSON
    }
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>Agent tool console</h2>
      <p className={styles.muted}>
        {available
          ? 'This browser supports WebMCP: the tools are registered for its agent.'
          : 'This browser has no WebMCP. The console below calls the same tool functions.'}
      </p>
      <form onSubmit={run}>
        <label htmlFor={nameId}>Tool</label>
        <select id={nameId} value={name} onChange={choose}>
          {tools.map((entry) => (
            <option key={entry.name}>{entry.name}</option>
          ))}
        </select>
        <p className={styles.muted}>
          {tool.annotations.readOnlyHint ? 'Read-only.' : 'Changes the page: asks you first.'} {tool.description}
        </p>
        <label htmlFor={argsId}>Arguments (JSON)</label>
        <textarea id={argsId} rows={3} value={args} onChange={(e) => setArgs(e.target.value)} />
        <p className={styles.actions}>
          <button type="submit">Run tool</button>
        </p>
      </form>
      <pre tabIndex={0} aria-label="Tool answer" role="status" className={styles.pre}>
        {answer}
      </pre>
    </section>
  );
}
