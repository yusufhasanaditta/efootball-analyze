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

/** eFootball team playstyles a manager can be proficient in (shown 0–99 in-game). */
export const TEAM_PLAYSTYLES = [
  "Possession Game", "Quick Counter", "Long Ball Counter", "Out Wide", "Long Ball", "Overload",
] as const;
export type TeamPlaystyle = (typeof TEAM_PLAYSTYLES)[number];

/** Individual player playstyles, as eFootball names them. */
export const PLAYER_PLAYSTYLES = [
  "Goal Poacher", "Dummy Runner", "Fox in the Box", "Target Man", "Deep-Lying Forward",
  "Prolific Winger", "Roaming Flank", "Cross Specialist", "Creative Playmaker", "Classic No. 10",
  "Hole Player", "Box-to-Box", "Orchestrator", "Anchor Man", "The Destroyer",
  "Build Up", "Extra Frontman", "Offensive Full-back", "Defensive Full-back", "Full-back Finisher",
  "Offensive Goalkeeper", "Defensive Goalkeeper",
] as const;

/** Card types seen in eFootball. Free text is still accepted for new ones. */
export const CARD_TYPES = [
  "Standard", "Featured", "Highlight", "POTW", "Epic", "Big Time", "Show Time", "Trending", "Legend",
] as const;

/** A player card in the database (seed or user-added). */
export interface PlayerCard {
  id: string;
  name: string;
  position: Position;
  overall: number;
  club?: string;
  nationality?: string;
  cardType?: string; // Standard, Epic, Big Time, Show Time, POTW...
  playstyle?: string; // one of PLAYER_PLAYSTYLES, or free text
  skills?: string[];
  level?: number;
  maxLevel?: number;
  /** Link to this card on efhub.com (validated by lib/efhub). */
  efhubUrl?: string;
  custom?: boolean;
  community?: boolean; // shared by another user via cloud
  updatedAt?: string;
}

export interface Manager {
  id: string;
  name: string;
  playstyle: string; // the manager's best team playstyle
  formation?: string;
  /** Team playstyle proficiency, 0–99, as shown on the manager card. */
  proficiency?: Partial<Record<TeamPlaystyle, number>>;
  booster?: string;
  efhubUrl?: string;
  custom?: boolean;
  updatedAt?: string;
}

/** eFootball League divisions run from 10 (lowest) to 1, with Top above. */
export const DIVISIONS = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] as const;

export interface Profile {
  username: string;
  teamName: string;
  managerId?: string;
  squad: string[]; // PlayerCard ids
  formation?: string;
  /** Team playstyle used in Game Plan. Defaults to the manager's best. */
  teamStyle?: string;
  /** Current eFootball League division (1–10). */
  division?: number;
  /** Division points this season, as shown in-game. */
  divisionPoints?: number;
  updatedAt?: string;
}

export const MATCH_MODES = ["Division", "Event", "Friendly", "Co-op", "Tour", "Other"] as const;
export type MatchMode = (typeof MATCH_MODES)[number];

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
  source: "vision" | "manual" | "demo" | "auto";
  /** Game mode the match was played in. */
  mode?: MatchMode;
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
