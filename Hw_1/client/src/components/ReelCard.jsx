import { useEffect, useId, useRef, useState } from 'react';
import { signReel } from '../api/reelsApi.js';
import RecoilTelemetryHud from './RecoilTelemetryHud.jsx';
import styles from './ReelCard.module.css';

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

// play() rejects when the browser blocks it or when a pause() interrupts it; the video then simply stays paused
function playSafely(video) {
  video?.play()?.catch(() => {});
}

export default function ReelCard({ reel, delta, onSigned }) {
  const cardRef = useRef(null);
  const videoRef = useRef(null);
  const pendingRef = useRef(false);
  const [playing, setPlaying] = useState(false); // follows the video's own events, not what we asked for
  const [muted, setMuted] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const titleId = useId();

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const video = videoRef.current;
        if (!video) return;
        if (entry.intersectionRatio >= 0.75) {
          if (!prefersReducedMotion()) playSafely(video);
        } else {
          video.pause();
        }
      },
      { threshold: 0.75 }
    );
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, []);

  const togglePlayback = () => (playing ? videoRef.current?.pause() : playSafely(videoRef.current));

  const sign = async () => {
    if (reel.signedByMe || pendingRef.current) return; // the ref blocks a second click before React renders again
    pendingRef.current = true;
    setPending(true);
    setMessage('');
    try {
      const { endorsements, duplicate } = await signReel(reel._id);
      onSigned(reel._id, endorsements);
      setMessage(duplicate ? 'You had already signed this reel.' : 'Signature recorded.');
    } catch (error) {
      setMessage(`Not signed: ${error.message}`);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <article ref={cardRef} className={styles.card} aria-labelledby={titleId}>
      <video
        ref={videoRef}
        className={styles.video}
        src={reel.videoUrl}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        aria-label={`${reel.title} (synthetic sample video)`}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />

      <header className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {reel.title}
        </h2>
        <p className={styles.meta}>
          {reel.playerTag} · {reel.stage} · {reel.server}
        </p>
      </header>

      <footer className={styles.footer}>
        <RecoilTelemetryHud reel={reel} delta={delta} running={playing} />
        <p className={styles.actions}>
          <button type="button" onClick={togglePlayback}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" aria-pressed={!muted} onClick={() => setMuted((value) => !value)}>
            Sound
          </button>
          <button type="button" aria-pressed={reel.signedByMe} aria-disabled={reel.signedByMe || pending} onClick={sign}>
            {reel.signedByMe ? 'Signed' : 'Sign appeal'} ({reel.endorsements})
          </button>
        </p>
        <p className={styles.status} role="status">
          {message}
        </p>
      </footer>
    </article>
  );
}
