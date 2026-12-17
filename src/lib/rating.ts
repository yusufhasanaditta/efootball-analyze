import { roleOf, type PlayerMatch, type Role } from "./types";

/**
 * Real-life style rating, modelled on how Sofascore-type ratings behave:
 * start at 6.0, add for positive actions, subtract for negative ones,
 * weight actions by role, clamp to 3.0–10.0.
 *
 * If the game's own rating is known it is blended in (40%), because it
 * sees things we can't (positioning, duels, dribbles).
 */
const WEIGHTS: Record<Role, {
  goal: number; assist: number; keyPass: number; shotOnTarget: number; shotOff: number;
  tackle: number; interception: number; save: number; passAcc: number; conceded: number; cleanSheet: number;
}> = {
  GK:  { goal: 1.5, assist: 1.0, keyPass: 0.2,  shotOnTarget: 0.1,  shotOff: 0,     tackle: 0.1,  interception: 0.1,  save: 0.3, passAcc: 0.4, conceded: -0.35, cleanSheet: 0.8 },
  DEF: { goal: 1.1, assist: 0.8, keyPass: 0.2,  shotOnTarget: 0.1,  shotOff: -0.03, tackle: 0.18, interception: 0.15, save: 0,   passAcc: 0.6, conceded: -0.15, cleanSheet: 0.5 },
  MID: { goal: 1.0, assist: 0.8, keyPass: 0.25, shotOnTarget: 0.12, shotOff: -0.04, tackle: 0.12, interception: 0.1,  save: 0,   passAcc: 0.8, conceded: -0.05, cleanSheet: 0.15 },
  ATT: { goal: 0.9, assist: 0.7, keyPass: 0.25, shotOnTarget: 0.15, shotOff: -0.06, tackle: 0.08, interception: 0.06, save: 0,   passAcc: 0.4, conceded: 0,     cleanSheet: 0 },
};

export interface RatingContext {
  goalsConceded: number;
  won: boolean;
  lost: boolean;
}

export function computeRating(p: Omit<PlayerMatch, "rating">, ctx: RatingContext): number {
  if (p.minutes <= 0) return 0;
  const w = WEIGHTS[roleOf(p.position)];
  const s = p.stats;
  const playedShare = Math.min(1, p.minutes / 90);

  let r = 6.0;
  r += p.goals * w.goal;
  r += p.assists * w.assist;
  r += s.keyPasses * w.keyPass;
  r += s.shotsOnTarget * w.shotOnTarget;
  r += Math.max(0, s.shots - s.shotsOnTarget) * w.shotOff;
  r += s.tackles * w.tackle;
  r += s.interceptions * w.interception;
  r += s.saves * w.save;

  // Pass accuracy: 80% is neutral. Only counts with a real sample.
  if (s.passes >= 8) {
    const acc = s.accuratePasses / s.passes;
    r += (acc - 0.8) * 5 * w.passAcc;
    r += Math.min(s.passes, 80) * 0.004; // involvement
  }

  r += ctx.goalsConceded * w.conceded * playedShare;
  if (ctx.goalsConceded === 0 && p.minutes >= 60) r += w.cleanSheet;
  if (ctx.won) r += 0.2;
  if (ctx.lost) r -= 0.2;
  if (p.yellow) r -= 0.2;
  if (p.red) r -= 1.5;

  // Short cameo: pull toward neutral 6.5 so 10-minute subs don't get extremes.
  if (p.minutes < 30) r = 6.5 + (r - 6.5) * (0.4 + p.minutes / 50);

  if (p.gameRating && p.gameRating > 0) {
    // eFootball shows ratings on a similar scale, so blend directly.
    r = r * 0.6 + p.gameRating * 0.4;
  }
  return Math.round(Math.max(3, Math.min(10, r)) * 10) / 10;
}

/** Recompute every player's rating from the match result. */
export function rateMatchPlayers<T extends Omit<PlayerMatch, "rating">>(
  players: T[],
  score: { home: number; away: number },
): (T & { rating: number })[] {
  return players.map((p) => {
    const own = p.side === "home" ? score.home : score.away;
    const opp = p.side === "home" ? score.away : score.home;
    return { ...p, rating: computeRating(p, { goalsConceded: opp, won: own > opp, lost: own < opp }) };
  });
}

/**
 * Colour bands for ratings. Chosen so the badge text keeps readable contrast
 * (white text, except the yellow band which uses dark text: see ratingDarkText).
 */
export function ratingColor(r: number): string {
  if (r >= 9) return "#2f4fe0";
  if (r >= 8) return "#00808f";
  if (r >= 7) return "#138a4c";
  if (r >= 6.5) return "#d4b400";
  if (r >= 6) return "#c25a0c";
  return "#c9301a";
}

export const ratingDarkText = (r: number) => r >= 6.5 && r < 7;
