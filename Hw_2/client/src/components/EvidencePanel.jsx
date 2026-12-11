import { Fragment, useId, useRef, useState } from 'react';
import { compareTimeline, queryTelemetry } from '../agent/actions.js';
import styles from './panels.module.css';

export default function EvidencePanel({ api, reelId }) {
  const titleId = useId();
  const [result, setResult] = useState(null);
  const latest = useRef(0); // an answer for an older click is ignored

  const show = (action) => async () => {
    const call = ++latest.current;
    setResult({ loading: true });
    try {
      const data = await action({ api }, { reelId });
      if (call === latest.current) setResult({ data });
    } catch (error) {
      if (call === latest.current) setResult({ error: error.message });
    }
  };

  return (
    <section className={styles.panel} aria-labelledby={titleId}>
      <h2 id={titleId}>Evidence for {reelId}</h2>
      <p className={styles.actions}>
        <button type="button" onClick={show(queryTelemetry)}>
          Show telemetry
        </button>
        <button type="button" onClick={show(compareTimeline)}>
          Compare ban timeline
        </button>
      </p>
      <output className={styles.output}>
        {result?.loading ? <p>Loading…</p> : null}
        {result?.error ? <p className={styles.warning}>{result.error}</p> : null}
        {result?.data ? (
          <dl className={styles.pairs}>
            {Object.entries(result.data).map(([key, value]) => (
              <Fragment key={key}>
                <dt>{key}</dt>
                <dd>{String(value)}</dd>
              </Fragment>
            ))}
          </dl>
        ) : null}
      </output>
    </section>
  );
}
