import { estimatePlayerStats } from "./estimate";
import { rateMatchPlayers } from "./rating";
import {
  emptyTeamStats,
  type Match, type MatchEvent, type MatchMode, type PlayerMatch, type PlayerStats, type Position, type TeamStats,
} from "./types";
import type { MatchExtraction } from "./vision";

/** Draft = editable shape used by the review form before saving. */
export interface DraftPlayer {
  name: string;
  position: Position;
  side: "home" | "away";
  minutes: number;
  goals: number;
  assists: number;
  gameRating: number | null;
  known: Partial<PlayerStats>;
  yellow: boolean;
  red: boolean;
}

export interface Draft {
  competition: string;
  date: string;
  userSide: "home" | "away";
  home: { name: string; score: number };
  away: { name: string; score: number };
  stats: { home: TeamStats; away: TeamStats };
  players: DraftPlayer[];
  events: MatchEvent[];
  source: Match["source"];
  mode?: MatchMode;
  movement?: Match["movement"];
}

const STAT_KEYS: (keyof PlayerStats)[] = [
  "passes", "accuratePasses", "keyPasses", "shots", "shotsOnTarget", "tackles", "interceptions", "saves",
];

function fillTeam(t: Record<keyof TeamStats, number | null>): TeamStats {
  const base = emptyTeamStats();
  for (const k of Object.keys(base) as (keyof TeamStats)[]) {
    const v = t[k];
    if (typeof v === "number") base[k] = v;
  }
  return base;
}

export function draftFromExtraction(x: MatchExtraction, userTeam: string): Draft {
  const userSide = userTeam && x.awayTeam.toLowerCase().includes(userTeam.toLowerCase()) ? "away" : "home";
  return {
    competition: x.mode === "Division" ? "eFootball League" : "eFootball",
    mode: (x.mode as MatchMode | null) ?? undefined,
    date: new Date().toISOString(),
    userSide,
    home: { name: x.homeTeam, score: x.homeScore },
    away: { name: x.awayTeam, score: x.awayScore },
    stats: { home: fillTeam(x.stats.home), away: fillTeam(x.stats.away) },
    players: x.players.map((p) => {
      const known: Partial<PlayerStats> = {};
      for (const k of STAT_KEYS) if (typeof p[k] === "number") known[k] = p[k] as number;
      return {
        name: p.name,
        position: p.position as Position,
        side: p.side,
        minutes: p.minutes ?? 90,
        goals: p.goals,
        assists: p.assists,
        gameRating: p.gameRating,
        known,
        yellow: p.yellow,
        red: p.red,
      };
    }),
    events: x.events.map((e) => ({ ...e, assist: e.assist ?? undefined })),
    source: "vision",
  };
}

export function emptyDraft(teamName: string): Draft {
  return {
    competition: "eFootball",
    date: new Date().toISOString(),
    userSide: "home",
    home: { name: teamName || "My Team", score: 0 },
    away: { name: "Opponent", score: 0 },
    stats: { home: emptyTeamStats(), away: emptyTeamStats() },
    players: [],
    events: [],
    source: "manual",
  };
}

/** Turn a reviewed draft into a saved match: fill estimates, compute ratings. */
export function finalizeDraft(d: Draft, id: string): Match {
  const players: Omit<PlayerMatch, "rating">[] = [];
  for (const side of ["home", "away"] as const) {
    const list = d.players.filter((p) => p.side === side);
    const est = estimatePlayerStats(list, d.stats[side]);
    list.forEach((p, i) => {
      players.push({
        name: p.name,
        position: p.position,
        side,
        minutes: p.minutes,
        goals: p.goals,
        assists: p.assists,
        gameRating: p.gameRating ?? undefined,
        stats: est[i].stats,
        estimated: est[i].estimated,
        yellow: p.yellow,
        red: p.red,
      });
    });
  }
  const score = { home: d.home.score, away: d.away.score };
  return {
    id,
    date: d.date,
    competition: d.competition,
    userSide: d.userSide,
    home: d.home,
    away: d.away,
    stats: d.stats,
    players: rateMatchPlayers(players, score),
    events: [...d.events].sort((a, b) => a.minute - b.minute),
    source: d.source,
    ...(d.mode ? { mode: d.mode } : {}),
    ...(d.movement ? { movement: d.movement } : {}),
  };
}

export function draftFromMatch(m: Match): Draft {
  return {
    competition: m.competition,
    date: m.date,
    userSide: m.userSide,
    home: m.home,
    away: m.away,
    stats: m.stats,
    players: m.players.map((p) => {
      const known: Partial<PlayerStats> = {};
      for (const k of STAT_KEYS) if (!p.estimated.includes(k)) known[k] = p.stats[k];
      return {
        name: p.name, position: p.position, side: p.side, minutes: p.minutes, goals: p.goals,
        assists: p.assists, gameRating: p.gameRating ?? null, known, yellow: !!p.yellow, red: !!p.red,
      };
    }),
    events: m.events,
    source: m.source,
    mode: m.mode,
    movement: m.movement,
  };
}
