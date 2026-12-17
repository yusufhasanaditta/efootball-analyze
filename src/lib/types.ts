export type Position =
  | "GK" | "CB" | "LB" | "RB"
  | "DMF" | "CMF" | "LMF" | "RMF" | "AMF"
  | "LWF" | "RWF" | "SS" | "CF";

export const POSITIONS: Position[] = [
  "GK", "CB", "LB", "RB", "DMF", "CMF", "LMF", "RMF", "AMF", "LWF", "RWF", "SS", "CF",
];

export type Role = "GK" | "DEF" | "MID" | "ATT";

export function roleOf(p: Position): Role {
  if (p === "GK") return "GK";
  if (p === "CB" || p === "LB" || p === "RB") return "DEF";
  if (p === "DMF" || p === "CMF" || p === "LMF" || p === "RMF" || p === "AMF") return "MID";
  return "ATT";
}

/** A player card in the database (seed or user-added). */
export interface PlayerCard {
  id: string;
  name: string;
  position: Position;
  overall: number;
  club?: string;
  nationality?: string;
  cardType?: string; // Standard, Epic, Highlight, Show Time...
  custom?: boolean;
  community?: boolean; // shared by another user via cloud
  updatedAt?: string;
}

export interface Manager {
  id: string;
  name: string;
  playstyle: string;
  formation?: string;
  custom?: boolean;
  updatedAt?: string;
}

export interface Profile {
  username: string;
  teamName: string;
  managerId?: string;
  squad: string[]; // PlayerCard ids
  updatedAt?: string;
}

export interface TeamStats {
  possession: number;
  shots: number;
  shotsOnTarget: number;
  passes: number;
  successfulPasses: number;
  crosses: number;
  interceptions: number;
  tackles: number;
  saves: number;
  fouls: number;
  offsides: number;
  corners: number;
  freeKicks: number;
}

export const TEAM_STAT_LABELS: Record<keyof TeamStats, string> = {
  possession: "Ball possession",
  shots: "Total shots",
  shotsOnTarget: "Shots on target",
  passes: "Passes",
  successfulPasses: "Accurate passes",
  crosses: "Crosses",
  interceptions: "Interceptions",
  tackles: "Tackles",
  saves: "Goalkeeper saves",
  fouls: "Fouls",
  offsides: "Offsides",
  corners: "Corner kicks",
  freeKicks: "Free kicks",
};

/** Per-player numbers. Fields listed in `estimated` were derived, not read from the game. */
export interface PlayerStats {
  passes: number;
  accuratePasses: number;
  keyPasses: number;
  shots: number;
  shotsOnTarget: number;
  tackles: number;
  interceptions: number;
  saves: number;
}

export const PLAYER_STAT_LABELS: Record<keyof PlayerStats, string> = {
  passes: "Passes",
  accuratePasses: "Accurate passes",
  keyPasses: "Key passes",
  shots: "Shots",
  shotsOnTarget: "Shots on target",
  tackles: "Tackles",
  interceptions: "Interceptions",
  saves: "Saves",
};

export interface PlayerMatch {
  name: string;
  position: Position;
  side: "home" | "away";
  minutes: number;
  goals: number;
  assists: number;
  /** Rating shown by eFootball itself, if read from screen. */
  gameRating?: number;
  stats: PlayerStats;
  estimated: (keyof PlayerStats)[];
  yellow?: boolean;
  red?: boolean;
  /** Our computed real-life style rating (3.0 – 10.0). */
  rating: number;
}

export interface MatchEvent {
  minute: number;
  type: "goal" | "own_goal" | "yellow" | "red";
  side: "home" | "away";
  player: string;
  assist?: string;
}

export interface Match {
  id: string;
  date: string; // ISO 8601
  competition: string;
  userSide: "home" | "away";
  home: { name: string; score: number };
  away: { name: string; score: number };
  stats: { home: TeamStats; away: TeamStats };
  players: PlayerMatch[];
  events: MatchEvent[];
  source: "vision" | "manual" | "demo";
  /** Team movement read from the in-game radar of a screen recording. */
  movement?: Movement;
  updatedAt?: string;
}

/** Heatmap grid size (pitch split into columns along its length, rows across). */
export const HEAT_COLS = 12;
export const HEAT_ROWS = 8;

/**
 * Positions are normalised so x = 0 is the user's own goal line and x = 1 the
 * goal they attack; y = 0 is the left touchline (looking up-pitch).
 */
export interface Movement {
  /** Radar frames read. */
  samples: number;
  /** Seconds of recording covered. */
  seconds: number;
  /** HEAT_COLS × HEAT_ROWS dot counts, row-major (index = row * HEAT_COLS + col). */
  heat: { user: number[]; opp: number[] };
  /** One point per time slice: where the play was. */
  timeline: { t: number; userX: number; oppX: number }[];
  /** Share of user-team dots in own / middle / attacking third. */
  thirds: [number, number, number];
}

export const emptyTeamStats = (): TeamStats => ({
  possession: 50, shots: 0, shotsOnTarget: 0, passes: 0, successfulPasses: 0,
  crosses: 0, interceptions: 0, tackles: 0, saves: 0, fouls: 0, offsides: 0,
  corners: 0, freeKicks: 0,
});
