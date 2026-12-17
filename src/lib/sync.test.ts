import { describe, expect, it } from "vitest";
import { fromItems, mergeItems, toItems, type Item } from "./sync";

const it_ = (kind: Item["kind"], id: string, updatedAt: string, deleted = false, data: unknown = { id, updatedAt }): Item =>
  ({ kind, id, updatedAt, deleted, data: deleted ? null : data });

describe("mergeItems", () => {
  it("keeps the newer copy and pushes local wins", () => {
    const local = [it_("match", "a", "2026-01-02"), it_("match", "b", "2026-01-01")];
    const remote = [it_("match", "a", "2026-01-01"), it_("match", "b", "2026-01-05"), it_("match", "c", "2026-01-03")];
    const { merged, push } = mergeItems(local, remote);
    const by = Object.fromEntries(merged.map((m) => [m.id, m.updatedAt]));
    expect(by).toEqual({ a: "2026-01-02", b: "2026-01-05", c: "2026-01-03" });
    expect(push.map((p) => p.id)).toEqual(["a"]);
  });

  it("a newer delete beats an older edit, and vice versa", () => {
    const { merged } = mergeItems([it_("match", "a", "2026-02-01", true)], [it_("match", "a", "2026-01-01")]);
    expect(merged[0].deleted).toBe(true);
    const back = mergeItems([it_("match", "a", "2026-01-01", true)], [it_("match", "a", "2026-02-01")]);
    expect(back.merged[0].deleted).toBe(false);
    expect(back.push).toHaveLength(0);
  });
});

describe("toItems / fromItems", () => {
  it("round-trips state including tombstones", () => {
    const s = {
      matches: [{ id: "m1", updatedAt: "2026-01-01" } as never],
      players: [],
      managers: [],
      profile: { username: "u", teamName: "T", squad: [], updatedAt: "2026-01-01" },
      deleted: [{ kind: "card" as const, id: "c1", updatedAt: "2026-01-02" }],
    };
    const back = fromItems(toItems(s), { username: "", teamName: "", squad: [] });
    expect(back.matches).toHaveLength(1);
    expect(back.deleted).toEqual(s.deleted);
    expect(back.profile.teamName).toBe("T");
  });
});
