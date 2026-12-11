import { fpsState } from '../utils/telemetry.js';
import styles from './RecoilTelemetryHud.module.css';

const BADGE = { NOMINAL: styles.nominal, MARGINAL: styles.marginal, DESYNC: styles.desync };

export default function RecoilTelemetryHud({ reel, delta, running }) {
  const { fps, verticalRecoilDeg, syncOffsetMs, server } = reel;
  const state = fpsState(fps);
  const signedDelta = `${delta > 0 ? '+' : ''}${delta.toFixed(1)}°`;
  const line = `${fps.toFixed(1)} FPS · RECOIL ${verticalRecoilDeg}° · SYNC ${syncOffsetMs} MS · SAMPLE DATA · `;

  return (
    <section className={styles.hud} aria-label={`Recoil telemetry, ${reel.title}`}>
      <p className={`${styles.badge} ${BADGE[state]}`}>{state}</p>
      <dl className={styles.metrics}>
        <dt>fps</dt>
        <dd>{fps.toFixed(1)}</dd>
        <dt>vertical recoil</dt>
        <dd>{verticalRecoilDeg}°</dd>
        <dt>sync offset</dt>
        <dd>{syncOffsetMs} ms</dd>
        <dt>vs {server} average</dt>
        <dd>{signedDelta}</dd>
      </dl>
      {/* decoration: the same numbers are in the list above */}
      <p className={styles.marquee} aria-hidden="true">
        <em className={running ? styles.track : `${styles.track} ${styles.paused}`}>{line + line}</em>
      </p>
    </section>
  );
}
