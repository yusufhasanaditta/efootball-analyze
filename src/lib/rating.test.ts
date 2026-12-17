import { describe, expect, it } from "vitest";
import { demoMatch } from "../data/demo";
import { estimatePlayerStats } from "./estimate";
import { computeRating } from "./rating";
import { emptyTeamStats, type PlayerMatch } from "./types";

const base = (over: Partial<PlayerMatch> = {}): Omit<PlayerMatch, "rating"> => ({
  name: "X", position: "CF", side: "home", minutes: 90, goals: 0, assists: 0,
  stats: { passes: 20, accuratePasses: 16, keyPasses: 0, shots: 0, shotsOnTarget: 0, tackles: 0, interceptions: 0, saves: 0 },
  estimated: [], ...over,
});
const draw = { goalsConceded: 1, won: false, lost: false };

describe("computeRating", () => {
  it("quiet 90 minutes sits near 6", () => {
    const r = computeRating(base(), draw);
    expect(r).toBeGreaterThanOrEqual(5.8);
    expect(r).toBeLessThanOrEqual(6.5);
  });

  it("goals and assists raise the rating", () => {
    const quiet = computeRating(base(), draw);
    const hat = computeRating(base({ goals: 3, assists: 1 }), draw);
    expect(hat).toBeGreaterThan(quiet + 2);
  });

  it("clamps between 3 and 10", () => {
    expect(computeRating(base({ goals: 9 }), { goalsConceded: 0, won: true, lost: false })).toBe(10);
    expect(computeRating(base({ position: "GK", red: true }), { goalsConceded: 9, won: false, lost: true })).toBeGreaterThanOrEqual(3);
  });

  it("keeper gains from saves and clean sheet, loses from goals conceded", () => {
    const gk = (saves: number, conceded: number) =>
      computeRating(base({ position: "GK", stats: { ...base().stats, saves } }), { goalsConceded: conceded, won: false, lost: false });
    expect(gk(6, 0)).toBeGreaterThan(gk(0, 0));
    expect(gk(2, 0)).toBeGreaterThan(gk(2, 4));
  });

  it("unplayed players get 0 (no rating)", () => {
    expect(computeRating(base({ minutes: 0 }), draw)).toBe(0);
  });

  it("blends in the in-game rating", () => {
    const low = computeRating(base({ gameRating: 5 }), draw);
    const high = computeRating(base({ gameRating: 9 }), draw);
    expect(high - low).toBeCloseTo(1.6, 1);
  });
});

describe("estimatePlayerStats", () => {
  it("keeps known values and splits team totals for the rest", () => {
    const team = { ...emptyTeamStats(), passes: 400, successfulPasses: 340, shots: 10, shotsOnTarget: 5, saves: 3 };
    const out = estimatePlayerStats([
      { position: "GK", minutes: 90, known: {} },
      { position: "CB", minutes: 90, known: { passes: 50 } },
      { position: "CF", minutes: 90, known: {} },
    ], team);
    expect(out[1].stats.passes).toBe(50);
    expect(out[1].estimated).not.toContain("passes");
    expect(out[0].estimated).toContain("passes");
    expect(out[2].stats.shots).toBeGreaterThan(out[1].stats.shots);
    expect(out[0].stats.saves).toBe(3);
  });
});

describe("demo match", () => {
  it("builds with ratings for every player and a sensible best player", () => {
    const m = demoMatch();
    expect(m.players.every((p) => p.rating >= 3 && p.rating <= 10)).toBe(true);
    const best = [...m.players].sort((a, b) => b.rating - a.rating)[0];
    expect(best.name).toBe("Kylian Mbappe");
  });
});
