/** Frames more than this far apart belong to different matches. */
const MATCH_GAP_MS = 8 * 60_000;

/** Splits frames (oldest first) into groups, one per match, by time gaps. */
export function groupFrames<T extends { time: number }>(frames: T[], gap = MATCH_GAP_MS): T[][] {
  const groups: T[][] = [];
  for (const f of frames) {
    const last = groups[groups.length - 1];
    if (last && f.time - last[last.length - 1].time <= gap) last.push(f);
    else groups.push([f]);
  }
  return groups;
}
