// apps/web/src/reels/ReelPlayer.tsx — one reel. It starts by itself only when at least 60 % of it is on screen AND the person has
// not asked for reduced motion; the play/pause button is a real <button> with aria-pressed (its text never changes).
import { useEffect, useRef, useState } from 'react';
import type { Reel } from '@s3t/contracts/reel';
import RecoilHud from './RecoilHud.tsx';
import { useReducedMotion } from './useReducedMotion.ts';
import styles from './ReelPlayer.module.css';

const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });

export default function ReelPlayer({ reel }: { reel: Reel }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const element = video.current;
    if (!element || reduced || typeof IntersectionObserver !== 'function') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) void element.play().catch(() => {}); // a browser may refuse autoplay: the button still works
          else element.pause();
        }
      },
      { threshold: 0.6 }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [reduced]);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setPlaying(false));
    else element.pause();
  };

  return (
    <article className={styles.reel} aria-labelledby={`reel-${reel._id}-author`}>
      <header className={styles.header}>
        <h3 id={`reel-${reel._id}-author`} className={styles.author}>
          {reel.username}
        </h3>
        <time className={styles.time} dateTime={reel.createdAt}>
          {when.format(new Date(reel.createdAt))}
        </time>
      </header>
      <video
        ref={video}
        className={styles.video}
        src={reel.videoUrl}
        {...(reel.posterUrl ? { poster: reel.posterUrl } : {})}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={reel.caption}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <p className={styles.caption}>{reel.caption}</p>
      <p className={styles.controls}>
        <button type="button" className={styles.button} aria-pressed={playing} aria-label={`Play reel by ${reel.username}`} onClick={toggle}>
          Play
        </button>
      </p>
      <RecoilHud video={video} telemetry={reel.telemetry} playing={playing} />
    </article>
  );
}
