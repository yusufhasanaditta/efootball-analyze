import { describe, expect, it } from "vitest";
import { parseMatchPages, parseRatingLine, parseScoreLine, parseSquadPages, parseStatLine, type OcrPage } from "./ocrParse";

const page = (rows: [string, number?][], width = 1000): OcrPage => ({
  width,
  lines: rows.map(([text, x = 500], i) => ({ text, x0: x - 100, x1: x + 100, y0: i * 40 })),
});

describe("parseStatLine", () => {
  it("reads home and away around the label", () => {
    expect(parseStatLine("12 Shots 8")).toEqual({ key: "shots", home: 12, away: 8 });
    expect(parseStatLine("5 Shots on Target 2")).toEqual({ key: "shotsOnTarget", home: 5, away: 2 });
    expect(parseStatLine("55% Possession 45%")).toEqual({ key: "possession", home: 55, away: 45 });
    expect(parseStatLine("4l2 Successful Passes 3O1")).toEqual({ key: "successfulPasses", home: 412, away: 301 });
  });
  it("ignores lines without both numbers", () => {
    expect(parseStatLine("Shots")).toBeNull();
    expect(parseStatLine("Match Stats")).toBeNull();
  });
});

describe("parseScoreLine", () => {
  it("reads teams and score", () => {
    expect(parseScoreLine("Demo FC 3 - 1 Rival United")).toEqual({ home: "Demo FC", away: "Rival United", homeScore: 3, awayScore: 1 });
  });
  it("skips clock times", () => {
    expect(parseScoreLine("90:00")).toBeNull();
  });
});

describe("parseRatingLine", () => {
  it("reads one or two rated players per line", () => {
    expect(parseRatingLine("CF Erling Haaland 8.5")).toEqual([{ position: "CF", name: "Erling Haaland", rating: 8.5 }]);
    expect(parseRatingLine("GK Alisson 6.5 CB Ruben Dias 7,0")).toEqual([
      { position: "GK", name: "Alisson", rating: 6.5 },
      { position: "CB", name: "Ruben Dias", rating: 7 },
    ]);
  });
});

describe("parseMatchPages", () => {
  it("builds a match from stats, ratings and summary pages", () => {
    const x = parseMatchPages([
      page([["Division 3"], ["Demo FC 2 - 1 Rival United"], ["58% Possession 42%"], ["14 Shots 6"], ["7 Shots on Target 2"]]),
      page([["CF Haaland 8.4", 250], ["CF Isak 7.1", 750], ["Haaland 23'", 250], ["Haaland 71'", 250], ["Isak 80'", 750]]),
    ], "Demo FC");
    expect(x.mode).toBe("Division");
    expect([x.homeTeam, x.awayTeam, x.homeScore, x.awayScore]).toEqual(["Demo FC", "Rival United", 2, 1]);
    expect(x.stats.home.possession).toBe(58);
    expect(x.stats.away.shotsOnTarget).toBe(2);
    expect(x.players.map((p) => [p.name, p.side, p.gameRating, p.goals])).toEqual([["Haaland", "home", 8.4, 2], ["Isak", "away", 7.1, 1]]);
    expect(x.events).toHaveLength(3);
  });
  it("falls back to the user's team and goal count without a score line", () => {
    const x = parseMatchPages([page([["Salah 12'", 200]])], "My Team");
    expect([x.homeTeam, x.homeScore, x.awayScore]).toEqual(["My Team", 1, 0]);
  });
});

describe("parseSquadPages", () => {
  it("reads cards, levels, playstyles, formation and manager proficiency", () => {
    const s = parseSquadPages([page([
      ["4-3-3"],
      ["CF 95 Erling Haaland"], ["Goal Poacher"], ["Lv 30/34"],
      ["92 CB Virgil van Dijk"], ["Build Up"],
      ["Possession Game 89"], ["Quick Counter 60"],
    ])]);
    expect(s.formation).toBe("4-3-3");
    expect(s.players).toEqual([
      expect.objectContaining({ name: "Erling Haaland", position: "CF", overall: 95, playstyle: "Goal Poacher", level: 30, maxLevel: 34 }),
      expect.objectContaining({ name: "Virgil van Dijk", position: "CB", overall: 92, playstyle: "Build Up" }),
    ]);
    expect(s.managerProficiency).toEqual([{ playstyle: "Possession Game", value: 89 }, { playstyle: "Quick Counter", value: 60 }]);
  });
});
