// Seed reels. The videos are short synthetic animations made by client/scripts/make-clips.mjs and the numbers are
// invented, so that the telemetry badges show all three states.
const reel = (title, playerTag, stage, server, file, fps, verticalRecoilDeg, syncOffsetMs, recordedAt) => ({
  title,
  playerTag,
  stage,
  server,
  videoUrl: `/clips/${file}.webm`,
  fps,
  verticalRecoilDeg,
  syncOffsetMs,
  recordedAt: new Date(recordedAt)
});

export const SEED_REELS = Object.freeze([
  reel('Sample POV: M416 spray, round 4', 'Himass', 'Grand Finals', 'SEA', 'clip-1', 60, 14.2, 0, '2026-09-21T13:10:00Z'),
  reel('Sample POV: Beryl transfer, round 2', 'TanVuu', 'Grand Finals', 'SEA', 'clip-2', 59.4, 17.8, 8, '2026-09-21T12:20:00Z'),
  reel('Sample POV: close-range entry', 'Himass', 'Survival Stage', 'SEA', 'clip-3', 57.1, 12.5, 24, '2026-09-20T11:05:00Z'),
  reel('Sample POV: bridge crossing', 'TanVuu', 'Group Stage', 'KRJP', 'clip-4', 48.6, 21.3, 96, '2026-09-19T09:45:00Z')
]);
