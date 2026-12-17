import type { Kind, State, Tombstone } from "./store";
import type { Manager, Match, PlayerCard, Profile } from "./types";

/** One synced unit: the shape stored in the `efs_items` table. */
export interface Item {
  kind: Kind;
  id: string;
  data: unknown;
  updatedAt: string;
  deleted: boolean;
}

type Synced = Pick<State, "matches" | "players" | "managers" | "profile" | "deleted">;

const EPOCH = "1970-01-01T00:00:00.000Z";
const key = (i: { kind: Kind; id: string }) => `${i.kind}:${i.id}`;

export function toItems(s: Synced): Item[] {
  const live = (kind: Kind, id: string, data: { updatedAt?: string }): Item =>
    ({ kind, id, data, updatedAt: data.updatedAt ?? EPOCH, deleted: false });
  return [
    ...s.matches.map((m) => live("match", m.id, m)),
    ...s.players.map((p) => live("card", p.id, p)),
    ...s.managers.map((m) => live("manager", m.id, m)),
    live("profile", "me", s.profile),
    ...s.deleted.map((t) => ({ kind: t.kind, id: t.id, data: null, updatedAt: t.updatedAt, deleted: true })),
  ];
}

export function fromItems(items: Item[], fallbackProfile: Profile): Synced {
  const out: Synced = { matches: [], players: [], managers: [], profile: fallbackProfile, deleted: [] };
  for (const i of items) {
    if (i.deleted) {
      out.deleted.push({ kind: i.kind, id: i.id, updatedAt: i.updatedAt } satisfies Tombstone);
      continue;
    }
    if (i.kind === "match") out.matches.push(i.data as Match);
    else if (i.kind === "card") out.players.push(i.data as PlayerCard);
    else if (i.kind === "manager") out.managers.push(i.data as Manager);
    else if (i.kind === "profile") out.profile = i.data as Profile;
  }
  return out;
}

/**
 * Last-writer-wins per item. Returns the merged set and the items the
 * server is missing or has older copies of.
 */
export function mergeItems(local: Item[], remote: Item[]): { merged: Item[]; push: Item[] } {
  const byKey = new Map<string, Item>();
  for (const r of remote) byKey.set(key(r), r);
  const push: Item[] = [];
  for (const l of local) {
    const r = byKey.get(key(l));
    if (!r || l.updatedAt > r.updatedAt) {
      byKey.set(key(l), l);
      push.push(l);
    }
  }
  return { merged: [...byKey.values()], push };
}
