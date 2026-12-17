import { roleOf, type PlayerStats, type Position, type TeamStats } from "./types";

/**
 * eFootball's post-match screen shows team totals but not every per-player
 * number. Fill gaps by sharing team totals across players by position.
 * Every filled field is reported back so the UI can label it "est.".
 */
const SHARE: Record<ReturnType<typeof roleOf>, { pass: number; shot: number; tackle: number; intercept: number }> = {
  GK:  { pass: 0.5, shot: 0,   tackle: 0.1, intercept: 0.3 },
  DEF: { pass: 1.1, shot: 0.3, tackle: 1.3, intercept: 1.4 },
  MID: { pass: 1.3, shot: 0.9, tackle: 1.0, intercept: 1.0 },
  ATT: { pass: 0.7, shot: 2.0, tackle: 0.4, intercept: 0.3 },
};

export interface EstimateInput {
  position: Position;
  minutes: number;
  known: Partial<PlayerStats>;
}

export function estimatePlayerStats(
  players: EstimateInput[],
  team: TeamStats,
): { stats: PlayerStats; estimated: (keyof PlayerStats)[] }[] {
  const weight = (p: EstimateInput, key: keyof typeof SHARE.GK) =>
    SHARE[roleOf(p.position)][key] * Math.min(1, p.minutes / 90);

  const totals = { pass: 0, shot: 0, tackle: 0, intercept: 0 };
  for (const p of players) {
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] += weight(p, key);
  }
  const share = (p: EstimateInput, key: keyof typeof totals, total: number) =>
    totals[key] > 0 ? Math.round((total * weight(p, key)) / totals[key]) : 0;

  const teamAcc = team.passes > 0 ? team.successfulPasses / team.passes : 0.8;
  const onTargetRate = team.shots > 0 ? team.shotsOnTarget / team.shots : 0.4;

  return players.map((p) => {
    const estimated: (keyof PlayerStats)[] = [];
    const pick = (key: keyof PlayerStats, fallback: number): number => {
      const v = p.known[key];
      if (typeof v === "number") return v;
      estimated.push(key);
      return fallback;
    };
    const passes = pick("passes", share(p, "pass", team.passes));
    const shots = pick("shots", share(p, "shot", team.shots));
    const stats: PlayerStats = {
      passes,
      accuratePasses: pick("accuratePasses", Math.round(passes * teamAcc)),
      keyPasses: pick("keyPasses", 0),
      shots,
      shotsOnTarget: pick("shotsOnTarget", Math.min(shots, Math.round(shots * onTargetRate))),
      tackles: pick("tackles", share(p, "tackle", team.tackles)),
      interceptions: pick("interceptions", share(p, "intercept", team.interceptions)),
      saves: pick("saves", p.position === "GK" ? team.saves : 0),
    };
    return { stats, estimated };
  });
}
