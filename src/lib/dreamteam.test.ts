import { describe, expect, it } from "vitest";
import { bestStyle, pickXI, suggestions } from "./dreamteam";
import { efhubLink, efhubSearchUrl, parseEfhubUrl } from "./efhub";
import type { Manager, PlayerCard, Position } from "./types";

const c = (name: string, position: Position, overall: number, extra: Partial<PlayerCard> = {}): PlayerCard =>
  ({ id: name, name, position, overall, ...extra });

describe("pickXI", () => {
  it("fills natural positions with the best OVR, then covers gaps", () => {
    const squad = [
      c("GK1", "GK", 85), c("GK2", "GK", 80),
      c("LB", "LB", 80), c("CB1", "CB", 84), c("CB2", "CB", 82), c("CB3", "CB", 79), c("RB", "RB", 81),
      c("DM", "DMF", 83), c("CM1", "CMF", 85), c("CM2", "CMF", 82),
      c("LW", "LWF", 86), c("CF", "CF", 88), c("RM", "RMF", 80),
    ];
    const xi = pickXI(squad, "4-3-3");
    expect(xi).toHaveLength(11);
    expect(xi[0].card?.name).toBe("GK1");
    const rwf = xi.find((p) => p.slot.pos === "RWF")!;
    expect(rwf.card?.name).toBe("RM");
    expect(rwf.natural).toBe(false);
    expect(xi.filter((p) => p.slot.pos === "CB").map((p) => p.card?.name)).toEqual(["CB1", "CB2"]);
  });

  it("leaves a slot empty when nobody can cover it", () => {
    const xi = pickXI([c("CF", "CF", 80)], "4-3-3");
    expect(xi.find((p) => p.slot.pos === "GK")!.card).toBeNull();
  });
});

describe("suggestions", () => {
  const mgr: Manager = { id: "m", name: "Coach", playstyle: "Quick Counter", proficiency: { "Quick Counter": 60, "Out Wide": 90 } };
  it("flags a manager weak in the chosen style", () => {
    const s = suggestions({ xi: [], bench: [], manager: mgr, style: "Quick Counter", formAvg: () => null });
    expect(s[0].tone).toBe("warn");
    expect(s[0].text).toContain("Out Wide");
  });
  it("suggests a bench player whose playstyle fits", () => {
    const starter = c("Slow", "CF", 85, { playstyle: "Target Man" });
    const bench = [c("Fast", "CF", 84, { playstyle: "Goal Poacher" })];
    const xi = [{ slot: { pos: "CF" as Position, x: 0.5, y: 0.8 }, card: starter, natural: true }];
    const s = suggestions({ xi, bench, style: "Quick Counter", formAvg: () => null });
    expect(s.some((x) => x.text.startsWith("Fast (Goal Poacher)"))).toBe(true);
  });
  it("picks the manager's best style by proficiency", () => {
    expect(bestStyle(mgr)).toEqual({ style: "Out Wide", value: 90 });
  });
});

describe("efhub links", () => {
  it("accepts only efhub card links", () => {
    expect(parseEfhubUrl("https://efhub.com/players/88046292699674")).toBe("https://efhub.com/players/88046292699674");
    expect(parseEfhubUrl("https://www.efhub.com/managers/17608829042904/", "managers")).toBe("https://efhub.com/managers/17608829042904");
    expect(parseEfhubUrl("https://efhub.com.evil.io/players/1234")).toBeNull();
    expect(parseEfhubUrl("javascript:alert(1)")).toBeNull();
    expect(parseEfhubUrl("http://efhub.com/players/1234")).toBeNull();
    expect(parseEfhubUrl("https://efhub.com/managers/1234", "players")).toBeNull();
  });
  it("falls back to a search link", () => {
    expect(efhubSearchUrl("Kylian Mbappé")).toBe("https://efhub.com/players?search=Kylian%20Mbapp%C3%A9");
    expect(efhubLink("Pedri", "not a link")).toBe("https://efhub.com/players?search=Pedri");
  });
});
