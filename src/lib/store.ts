import { useSyncExternalStore } from "react";
import { SEED_MANAGERS, SEED_PLAYERS } from "../data/seed";
import type { Manager, Match, PlayerCard, Profile } from "./types";

/**
 * localStorage-backed store. Every user-owned item carries `updatedAt`, and
 * deletions leave a tombstone, so cloud sync can merge devices per item.
 */
const KEYS = {
  matches: "efs.matches",
  players: "efs.players",
  managers: "efs.managers",
  profile: "efs.profile",
  deleted: "efs.deleted",
  community: "efs.community",
  apiKey: "efs.apiKey",
  geminiKey: "efs.geminiKey",
  reader: "efs.reader",
  theme: "efs.theme",
} as const;

export type Kind = "match" | "card" | "manager" | "profile";
export interface Tombstone { kind: Kind; id: string; updatedAt: string }
export type Theme = "light" | "dark";
/** How screenshots are read: on-device OCR (free, default), Google Gemini (free key) or Claude (paid key). */
export type Reader = "ocr" | "gemini" | "claude";

export interface State {
  matches: Match[];
  players: PlayerCard[]; // user-added cards only; seed merged on read
  managers: Manager[];
  profile: Profile;
  deleted: Tombstone[];
  community: PlayerCard[]; // cached cloud community cards (read-only)
  apiKey: string;
  geminiKey: string;
  reader: Reader;
  theme: Theme;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const prefersDark = typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;

let state: State = {
  matches: read(KEYS.matches, []),
  players: read(KEYS.players, []),
  managers: read(KEYS.managers, []),
  profile: read(KEYS.profile, { username: "", teamName: "My Team", squad: [] }),
  deleted: read(KEYS.deleted, []),
  community: read(KEYS.community, []),
  apiKey: localStorage.getItem(KEYS.apiKey) ?? "",
  geminiKey: localStorage.getItem(KEYS.geminiKey) ?? "",
  reader: (localStorage.getItem(KEYS.reader) as Reader | null) ?? "ocr",
  theme: (localStorage.getItem(KEYS.theme) as Theme | null) ?? (prefersDark ? "dark" : "light"),
};

const listeners = new Set<() => void>();
/** Fired only for changes to synced data (not theme / key / community cache). */
const dataListeners = new Set<() => void>();

function persist<K extends keyof State>(key: K, value: State[K]) {
  if (key === "apiKey" || key === "geminiKey" || key === "reader" || key === "theme") localStorage.setItem(KEYS[key], value as string);
  else localStorage.setItem(KEYS[key], JSON.stringify(value));
}

function set(patch: Partial<State>, synced = true) {
  state = { ...state, ...patch };
  for (const k of Object.keys(patch) as (keyof State)[]) persist(k, state[k]);
  listeners.forEach((l) => l());
  if (synced) dataListeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export function useStore(): State {
  return useSyncExternalStore(subscribe, () => state);
}

export const getState = () => state;

export function onDataChange(l: () => void) {
  dataListeners.add(l);
  return () => { dataListeners.delete(l); };
}

export const allPlayers = (s: State): PlayerCard[] => {
  const seen = new Set(s.players.map((p) => p.id));
  const community = s.community.filter((c) => !seen.has(c.id));
  // A user copy of a seed card (same id, e.g. after editing its level) replaces it.
  return [...s.players, ...community, ...SEED_PLAYERS.filter((c) => !seen.has(c.id))];
};
/** User managers first; a user copy of a seed manager (same id) replaces it. */
export const allManagers = (s: State) => {
  const mine = new Set(s.managers.map((m) => m.id));
  return [...s.managers, ...SEED_MANAGERS.filter((m) => !mine.has(m.id))];
};

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const now = () => new Date().toISOString();

const tomb = (kind: Kind, id: string): Tombstone[] => [
  { kind, id, updatedAt: now() },
  ...state.deleted.filter((t) => !(t.kind === kind && t.id === id)),
];
const untomb = (kind: Kind, id: string) => state.deleted.filter((t) => !(t.kind === kind && t.id === id));

export const actions = {
  saveMatch(m: Match) {
    const rest = state.matches.filter((x) => x.id !== m.id);
    set({
      matches: [{ ...m, updatedAt: now() }, ...rest].sort((a, b) => b.date.localeCompare(a.date)),
      deleted: untomb("match", m.id),
    });
  },
  deleteMatch(id: string) {
    set({ matches: state.matches.filter((m) => m.id !== id), deleted: tomb("match", id) });
  },
  savePlayer(p: PlayerCard) {
    set({
      players: [{ ...p, custom: true, community: undefined, updatedAt: now() }, ...state.players.filter((x) => x.id !== p.id)],
      deleted: untomb("card", p.id),
    });
  },
  deletePlayer(id: string) {
    set({
      players: state.players.filter((p) => p.id !== id),
      deleted: tomb("card", id),
      profile: { ...state.profile, squad: state.profile.squad.filter((x) => x !== id), updatedAt: now() },
    });
  },
  saveManager(m: Manager) {
    set({ managers: [{ ...m, custom: true, updatedAt: now() }, ...state.managers.filter((x) => x.id !== m.id)], deleted: untomb("manager", m.id) });
  },
  deleteManager(id: string) {
    set({ managers: state.managers.filter((m) => m.id !== id), deleted: tomb("manager", id) });
  },
  setProfile(p: Profile) {
    set({ profile: { ...p, updatedAt: now() } });
  },
  toggleSquad(id: string) {
    const sq = state.profile.squad;
    actions.setProfile({ ...state.profile, squad: sq.includes(id) ? sq.filter((x) => x !== id) : [...sq, id] });
  },
  setApiKey(k: string) {
    set({ apiKey: k.trim() }, false);
  },
  setGeminiKey(k: string) {
    set({ geminiKey: k.trim() }, false);
  },
  setReader(r: Reader) {
    set({ reader: r }, false);
  },
  setTheme(t: Theme) {
    set({ theme: t }, false);
  },
  setCommunity(cards: PlayerCard[]) {
    set({ community: cards.map((c) => ({ ...c, community: true, custom: false })) }, false);
  },
  /** Replace synced data wholesale (used by cloud merge). Does not trigger another sync. */
  replaceSynced(d: Pick<State, "matches" | "players" | "managers" | "profile" | "deleted">) {
    set({ ...d, matches: [...d.matches].sort((a, b) => b.date.localeCompare(a.date)) }, false);
  },
  exportAll(): string {
    const { matches, players, managers, profile } = state;
    return JSON.stringify({ matches, players, managers, profile }, null, 2);
  },
  importAll(json: string) {
    const d = JSON.parse(json) as Partial<State>;
    const t = now();
    const stamp = <T extends { updatedAt?: string }>(xs: T[]) => xs.map((x) => ({ ...x, updatedAt: t }));
    set({
      ...(Array.isArray(d.matches) ? { matches: stamp(d.matches) } : {}),
      ...(Array.isArray(d.players) ? { players: stamp(d.players) } : {}),
      ...(Array.isArray(d.managers) ? { managers: stamp(d.managers) } : {}),
      ...(d.profile ? { profile: { ...d.profile, updatedAt: t } } : {}),
    });
  },
};
