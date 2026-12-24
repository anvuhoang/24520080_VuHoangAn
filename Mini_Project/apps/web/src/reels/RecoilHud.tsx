// apps/web/src/reels/RecoilHud.tsx — the Recoil Telemetry HUD: a live crosshair that follows the recorded recoil of the clip.
// One requestAnimationFrame loop while the video plays (so ~60 updates a second on a 60 Hz screen). The moving dot is moved by
// writing its style directly, NOT through React state: 60 renders a second would be wasted work. React state only holds the
// readout, refreshed twice a second. The loop is cancelled on pause and on unmount.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { sampleAt, type TelemetryPoint } from '@s3t/contracts/reel';
import styles from './RecoilHud.module.css';

const READOUT_MS = 500;

export function peakRecoil(points: readonly TelemetryPoint[]): number {
  return points.reduce((peak, p) => Math.max(peak, Math.hypot(p.x, p.y)), 0);
}

export default function RecoilHud({ video, telemetry, playing }: { video: RefObject<HTMLVideoElement | null>; telemetry: readonly TelemetryPoint[] | undefined; playing: boolean }) {
  const dot = useRef<HTMLSpanElement>(null);
  const [readout, setReadout] = useState({ x: 0, y: 0, fps: 0 });

  useEffect(() => {
    if (!playing || !telemetry || telemetry.length === 0) return undefined;
    let frame = 0;
    let frames = 0;
    let windowStart = performance.now();
    const tick = (now: number) => {
      const element = video.current;
      const point = element ? sampleAt(telemetry, element.currentTime) : null;
      if (point && dot.current) {
        // -1..1 maps to 0..100 % of the box; y grows upward, the screen's y grows downward
        dot.current.style.left = `${(point.x + 1) * 50}%`;
        dot.current.style.top = `${(1 - point.y) * 50}%`;
      }
      frames += 1;
      if (now - windowStart >= READOUT_MS) {
        setReadout({ x: point?.x ?? 0, y: point?.y ?? 0, fps: Math.round((frames * 1000) / (now - windowStart)) });
        frames = 0;
        windowStart = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, telemetry, video]);

  if (!telemetry || telemetry.length === 0) return <p className={styles.none}>No recoil telemetry was recorded for this reel.</p>;

  return (
    <div className={styles.hud}>
      <div className={styles.field} aria-hidden="true">
        <span className={styles.cross} />
        <span ref={dot} className={styles.dot} />
      </div>
      <p className={styles.readout}>
        Recoil telemetry · peak {peakRecoil(telemetry).toFixed(2)}
        {playing ? ` · x ${readout.x.toFixed(2)} y ${readout.y.toFixed(2)} · HUD ${readout.fps} fps` : ' · paused'}
      </p>
    </div>
  );
}
