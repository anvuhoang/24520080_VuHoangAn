// Frame-rate state of a clip (slide 30): NOMINAL is 60 fps within 1 %, MARGINAL down to 55, below that DESYNC.
export function fpsState(fps) {
  if (!Number.isFinite(fps)) return 'DESYNC';
  if (fps >= 59.4) return 'NOMINAL';
  return fps >= 55 ? 'MARGINAL' : 'DESYNC';
}

// How far a clip's recoil is from the average of all clips recorded on the same server (the deck calls this
// calcZoneDelta and does not define it). Computed from every clip, not from the filtered list.
export function zoneDelta(reel, reels) {
  const zone = reels.filter((other) => other.server === reel.server);
  if (zone.length === 0) return 0;
  const average = zone.reduce((sum, other) => sum + other.verticalRecoilDeg, 0) / zone.length;
  return Math.round((reel.verticalRecoilDeg - average) * 10) / 10;
}
