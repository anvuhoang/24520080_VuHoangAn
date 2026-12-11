export const ALL = 'All';
export const PLAYERS = [ALL, 'Himass', 'TanVuu'];
export const STAGES = [ALL, 'Group Stage', 'Survival Stage', 'Grand Finals'];

export function filterReels(reels, { player, stage }) {
  return reels.filter(
    (reel) => (player === ALL || reel.playerTag === player) && (stage === ALL || reel.stage === stage)
  );
}
