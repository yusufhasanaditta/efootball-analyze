import { useSyncExternalStore } from "react";
import { SEED_MANAGERS, SEED_PLAYERS } from "../data/seed";
import type { Manager, Match, PlayerCard, Profile } from "./types";

/** Tiny localStorage-backed store. All data stays in this browser. */
const KEYS = {
  matches: "efs.matches",
  players: "efs.players",
  managers: "efs.managers",
  profile: "efs.profile",
  apiKey: "efs.apiKey",
} as const;

interface State {
  matches: Match[];
  players: PlayerCard[]; // user-added cards only; seed merged on read
  managers: Manager[];
  profile: Profile;
  apiKey: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

let state: State = {
  matches: read(KEYS.matches, []),
  players: read(KEYS.players, []),
  managers: read(KEYS.managers, []),
  profile: read(KEYS.profile, { username: "", teamName: "My Team", squad: [] }),
  apiKey: localStorage.getItem(KEYS.apiKey) ?? "",
};

const listeners = new Set<() => void>();

function set<K extends keyof State>(key: K, value: State[K]) {
  state = { ...state, [key]: value };
  if (key === "apiKey") localStorage.setItem(KEYS.apiKey, value as string);
  else localStorage.setItem(KEYS[key], JSON.stringify(value));
  listeners.forEach((l) => l());
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export const getState = () => state;

export const allPlayers = (s: State) => [...s.players, ...SEED_PLAYERS];
export const allManagers = (s: State) => [...s.managers, ...SEED_MANAGERS];

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const actions = {
  saveMatch(m: Match) {
    const rest = state.matches.filter((x) => x.id !== m.id);
    set("matches", [m, ...rest].sort((a, b) => b.date.localeCompare(a.date)));
  },
  deleteMatch(id: string) {
    set("matches", state.matches.filter((m) => m.id !== id));
  },
  savePlayer(p: PlayerCard) {
    set("players", [{ ...p, custom: true }, ...state.players.filter((x) => x.id !== p.id)]);
  },
  deletePlayer(id: string) {
    set("players", state.players.filter((p) => p.id !== id));
    set("profile", { ...state.profile, squad: state.profile.squad.filter((x) => x !== id) });
  },
  saveManager(m: Manager) {
    set("managers", [{ ...m, custom: true }, ...state.managers.filter((x) => x.id !== m.id)]);
  },
  setProfile(p: Profile) {
    set("profile", p);
  },
  toggleSquad(id: string) {
    const sq = state.profile.squad;
    set("profile", { ...state.profile, squad: sq.includes(id) ? sq.filter((x) => x !== id) : [...sq, id] });
  },
  setApiKey(k: string) {
    set("apiKey", k.trim());
  },
  exportAll(): string {
    const { apiKey: _omit, ...rest } = state;
    return JSON.stringify(rest, null, 2);
  },
  importAll(json: string) {
    const d = JSON.parse(json) as Partial<State>;
    if (Array.isArray(d.matches)) set("matches", d.matches);
    if (Array.isArray(d.players)) set("players", d.players);
    if (Array.isArray(d.managers)) set("managers", d.managers);
    if (d.profile) set("profile", d.profile);
  },
};
