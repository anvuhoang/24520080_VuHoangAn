// client/src/components/ReelCard.jsx
import { useEffect, useRef, useState } from 'react';
import styles from './Reels.module.css';

export default function ReelCard({ clip = {}, onEndorse }) {
  const {
    _id = '',
    title = 'Untitled Handcam',
    playerTag = 'Himass',
    stage = 'PGS Finals',
    videoUrl = '',
    fps = 60,
    verticalRecoilDeg = 14.0,
    syncOffsetMs = 0,
    endorsements = 0
  } = clip;

  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  useEffect(() => {
    const target = containerRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const video = videoRef.current;
        if (!video) return;

        if (entry.isIntersecting) {
          const playPromise = video.play?.();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise
              .then(() => setIsPlaying(true))
              .catch(() => {
                setIsMuted(true);
                setIsPlaying(false);
              });
          } else {
            setIsPlaying(true);
          }
        } else {
          video.pause?.();
          setIsPlaying(false);
        }
      },
      { threshold: 0.75 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const handleTogglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause?.();
      setIsPlaying(false);
    } else {
      const playPromise = video.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(() => {
            setIsMuted(true);
            setIsPlaying(false);
          });
      } else {
        setIsPlaying(true);
      }
    }
  };

  return (
    <article
      ref={containerRef}
      className={styles.reelCard}
      aria-labelledby={`reel-title-${_id}`}
    >
      <video
        ref={videoRef}
        className={styles.video}
        src={videoUrl || undefined}
        muted={isMuted}
        loop
        playsInline
        preload="metadata"
        aria-label={title}
      />

      <header className={styles.overlayHeader}>
        <h3 id={`reel-title-${_id}`} className={styles.reelTitle}>
          {title}
        </h3>
        <p className={styles.reelMeta}>
          {playerTag} · {stage} · {fps.toFixed(1)} fps · Recoil {verticalRecoilDeg}° · Offset {syncOffsetMs}ms
        </p>
      </header>

      <aside className={styles.tickerWrap} aria-label="Telemetry marquee">
        <p className={styles.tickerTrack}>
          TELEMETRY VERIFIED: {playerTag} @ {fps.toFixed(1)} FPS · VERTICAL RECOIL {verticalRecoilDeg}° · SYNC OFFSET {syncOffsetMs}MS ·
        </p>
      </aside>

      <footer className={styles.controls}>
        <button
          type="button"
          className={styles.controlBtn}
          aria-pressed={isPlaying}
          aria-label="Toggle reel playback"
          onClick={handleTogglePlayback}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>

        <button
          type="button"
          className={styles.controlBtn}
          aria-pressed={!isMuted}
          aria-label={isMuted ? 'Unmute reel audio' : 'Mute reel audio'}
          onClick={() => setIsMuted((m) => !m)}
        >
          {isMuted ? 'Muted' : 'Sound On'}
        </button>

        <button
          type="button"
          className={styles.endorseBtn}
          onClick={() => onEndorse?.(_id)}
        >
          Endorse ({endorsements})
        </button>
      </footer>
    </article>
  );
}
