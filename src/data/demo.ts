import { finalizeDraft, type Draft, type DraftPlayer } from "../lib/buildMatch";
import { MovementTracker, type Dot } from "../lib/radar";
import type { Match, Movement, Position } from "../lib/types";

/** Synthetic radar track for the demo: a 4-3-3 shape that surges forward in waves. */
function demoMovement(): Movement {
  const shape: Dot[] = [
    { x: 0.05, y: 0.5 }, { x: 0.22, y: 0.15 }, { x: 0.2, y: 0.38 }, { x: 0.2, y: 0.62 }, { x: 0.22, y: 0.85 },
    { x: 0.38, y: 0.5 }, { x: 0.45, y: 0.3 }, { x: 0.47, y: 0.68 }, { x: 0.66, y: 0.18 }, { x: 0.7, y: 0.5 }, { x: 0.66, y: 0.82 },
  ];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  const t = new MovementTracker({ attackRight: true, swapAtHalf: false });
  for (let i = 0; i < 600; i++) {
    const phase = i / 600;
    // User pushes early and after the break, opponent has a spell around 50'.
    const push = 0.14 * Math.sin(phase * Math.PI * 5) + (phase > 0.5 && phase < 0.62 ? -0.16 : 0.04);
    const user = shape.map((d, k) => ({
      x: Math.min(0.98, Math.max(0.02, d.x + (k ? push : push / 4) + rnd() * 0.12)),
      y: Math.min(0.98, Math.max(0.02, d.y + rnd() * 0.14)),
    }));
    const opp = shape.map((d, k) => ({
      x: Math.min(0.98, Math.max(0.02, 1 - d.x + (k ? push : push / 4) + rnd() * 0.12)),
      y: Math.min(0.98, Math.max(0.02, 1 - d.y + rnd() * 0.14)),
    }));
    t.push(i, user, opp);
  }
  return t.result()!;
}

/** Sample match so new users see a full match page before capturing their own. */
const pl = (side: "home" | "away", name: string, position: Position, extra: Partial<DraftPlayer> = {}): DraftPlayer => ({
  name, position, side, minutes: 90, goals: 0, assists: 0, gameRating: null, known: {}, yellow: false, red: false, ...extra,
});

export function demoMatch(): Match {
  const d: Draft = {
    competition: "Demo · Division 3",
    date: "2026-12-16T19:30:00.000Z",
    userSide: "home",
    home: { name: "Demo FC", score: 3 },
    away: { name: "Rival United", score: 1 },
    stats: {
      home: { possession: 56, shots: 14, shotsOnTarget: 7, passes: 412, successfulPasses: 361, crosses: 9, interceptions: 11, tackles: 17, saves: 3, fouls: 6, offsides: 2, corners: 5, freeKicks: 8 },
      away: { possession: 44, shots: 8, shotsOnTarget: 4, passes: 318, successfulPasses: 259, crosses: 6, interceptions: 14, tackles: 15, saves: 4, fouls: 9, offsides: 1, corners: 3, freeKicks: 6 },
    },
    players: [
      pl("home", "Thibaut Courtois", "GK", { gameRating: 6.8 }),
      pl("home", "Achraf Hakimi", "RB", { assists: 1, gameRating: 7.2 }),
      pl("home", "Virgil van Dijk", "CB", { gameRating: 7.0 }),
      pl("home", "William Saliba", "CB", { gameRating: 6.9, yellow: true }),
      pl("home", "Nuno Mendes", "LB", { gameRating: 6.6 }),
      pl("home", "Rodri", "DMF", { gameRating: 7.1 }),
      pl("home", "Pedri", "CMF", { assists: 1, gameRating: 7.4 }),
      pl("home", "Jude Bellingham", "AMF", { goals: 1, gameRating: 7.8 }),
      pl("home", "Lamine Yamal", "RWF", { assists: 1, gameRating: 7.5, minutes: 75 }),
      pl("home", "Vinicius Junior", "LWF", { gameRating: 6.7 }),
      pl("home", "Kylian Mbappe", "CF", { goals: 2, gameRating: 8.6 }),
      pl("home", "Bukayo Saka", "RWF", { gameRating: 6.4, minutes: 15 }),
      pl("away", "Alisson", "GK", { gameRating: 6.1 }),
      pl("away", "Trent Alexander-Arnold", "RB", { gameRating: 6.0 }),
      pl("away", "Ruben Dias", "CB", { gameRating: 5.9 }),
      pl("away", "Antonio Rudiger", "CB", { gameRating: 6.0 }),
      pl("away", "Alphonso Davies", "LB", { gameRating: 6.2 }),
      pl("away", "Declan Rice", "DMF", { gameRating: 6.4 }),
      pl("away", "Federico Valverde", "CMF", { gameRating: 6.5, assists: 1 }),
      pl("away", "Martin Odegaard", "AMF", { gameRating: 6.3 }),
      pl("away", "Mohamed Salah", "RWF", { gameRating: 6.9, goals: 1 }),
      pl("away", "Raphinha", "LWF", { gameRating: 6.0 }),
      pl("away", "Erling Haaland", "CF", { gameRating: 6.2 }),
    ],
    events: [
      { minute: 12, type: "goal", side: "home", player: "Kylian Mbappe", assist: "Pedri" },
      { minute: 34, type: "yellow", side: "home", player: "William Saliba" },
      { minute: 51, type: "goal", side: "away", player: "Mohamed Salah", assist: "Federico Valverde" },
      { minute: 63, type: "goal", side: "home", player: "Jude Bellingham", assist: "Lamine Yamal" },
      { minute: 88, type: "goal", side: "home", player: "Kylian Mbappe", assist: "Achraf Hakimi" },
    ],
    source: "demo",
    movement: demoMovement(),
  };
  return finalizeDraft(d, "demo_match");
}
