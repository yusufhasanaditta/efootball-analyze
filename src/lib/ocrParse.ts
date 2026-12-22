import { MATCH_MODES, PLAYER_PLAYSTYLES, POSITIONS, TEAM_PLAYSTYLES } from "./types";
import type { MatchExtraction, SquadExtraction } from "./vision";

/**
 * Turns OCR text from eFootball screens into the same shapes the AI readers return.
 * Pure functions, no OCR engine here, so the rules can be tested with plain strings.
 * eFootball lays stats out as "home value · label · away value" rows, ratings as
 * "position · name · rating" rows, one team per half of the screen.
 */
export interface OcrLine { text: string; x0: number; x1: number; y0: number }
export interface OcrPage { width: number; lines: OcrLine[] }

type TeamStats = MatchExtraction["stats"]["home"];
type StatKey = keyof TeamStats;

/** Longest labels first, so "shots on target" wins over "shots". */
const STAT_LABELS: [StatKey, string[]][] = [
  ["shotsOnTarget", ["shots on target", "on target"]],
  ["successfulPasses", ["successful passes", "completed passes", "accurate passes"]],
  ["corners", ["corner kicks", "corners"]],
  ["freeKicks", ["free kicks"]],
  ["possession", ["possession", "ball possession"]],
  ["interceptions", ["interceptions"]],
  ["offsides", ["offsides", "offside"]],
  ["crosses", ["crosses"]],
  ["tackles", ["tackles"]],
  ["saves", ["saves"]],
  ["fouls", ["fouls"]],
  ["passes", ["passes"]],
  ["shots", ["shots"]],
];

const POS_RE = POSITIONS.join("|");
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9%.\-:/' ]+/g, " ").replace(/\s+/g, " ").trim();

/** OCR often reads 0 as O and 1 as l or I inside numbers. */
const fixDigits = (s: string) => s.replace(/(?<=\d)[oO](?=\d|%|\b)|(?<=\b)[oO](?=\d)/g, "0").replace(/(?<=\d)[lI|](?=\d|\b)|(?<=\b)[lI|](?=\d)/g, "1");

const ints = (s: string) => [...fixDigits(s).matchAll(/\d+/g)].map((m) => Number(m[0]));

const emptyStats = (): TeamStats => ({
  possession: null, shots: null, shotsOnTarget: null, passes: null, successfulPasses: null, crosses: null,
  interceptions: null, tackles: null, saves: null, fouls: null, offsides: null, corners: null, freeKicks: null,
});

/** "12 Shots 8" → shots 12/8. Returns the stat and both numbers, or null. */
export function parseStatLine(text: string): { key: StatKey; home: number; away: number } | null {
  const t = norm(text);
  for (const [key, labels] of STAT_LABELS) {
    const label = labels.find((l) => t.includes(l));
    if (!label) continue;
    const i = t.indexOf(label);
    const left = ints(t.slice(0, i));
    const right = ints(t.slice(i + label.length));
    if (!left.length || !right.length) return null;
    const home = left[left.length - 1], away = right[0];
    if (key === "possession" && (home > 100 || away > 100)) return null;
    return { key, home, away };
  }
  return null;
}

/** The scoreline: "Demo FC 3 - 1 Rival United". Skips clock times like 90:00. */
export function parseScoreLine(text: string): { home: string; away: string; homeScore: number; awayScore: number } | null {
  const t = fixDigits(text).replace(/\s+/g, " ").trim();
  const m = t.match(/^(.*?)(?:^|\s)(\d{1,2})\s*[-–—]\s*(\d{1,2})(?:\s|$)(.*)$/);
  if (!m) return null;
  const hs = Number(m[2]), as = Number(m[3]);
  if (hs > 20 || as > 20) return null;
  const clean = (s: string) => s.replace(/[^A-Za-z0-9 .'&-]/g, " ").replace(/\b(FT|HT|Full ?time)\b/gi, "").replace(/\s+/g, " ").trim();
  return { home: clean(m[1]), away: clean(m[4]), homeScore: hs, awayScore: as };
}

/** "CF Erling Haaland 8.5" → one rated player. A line can hold two (one per team). */
export function parseRatingLine(text: string): { position: string; name: string; rating: number }[] {
  const t = fixDigits(text).replace(/[|]/g, " ").replace(/\s+/g, " ").trim();
  const re = new RegExp(`(?:\\b(${POS_RE})\\s+)?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.' -]{1,32}?)\\s+(?:(${POS_RE})\\s+)?(\\d{1,2}[.,]\\d)(?=\\s|$)`, "g");
  const out: { position: string; name: string; rating: number }[] = [];
  for (const m of t.matchAll(re)) {
    const rating = Number(m[4].replace(",", "."));
    const name = m[2].trim().replace(/\s+[A-Z]$/, "");
    if (rating < 3 || rating > 10 || name.length < 2) continue;
    if (/\b(rating|average|team|match|stats?)\b/i.test(name)) continue;
    out.push({ position: m[1] ?? m[3] ?? "CMF", name, rating });
  }
  return out;
}

/** "Haaland 23'" goal lines from the match summary. */
export function parseGoalLine(text: string): { player: string; minute: number }[] {
  const out: { player: string; minute: number }[] = [];
  for (const m of fixDigits(text).matchAll(/([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.' -]{1,30}?)\s+(\d{1,3})(?:\+\d+)?\s*['’`′]/g)) {
    const minute = Number(m[2]);
    if (minute >= 1 && minute <= 130) out.push({ player: m[1].trim(), minute });
  }
  return out;
}

const sideOf = (l: OcrLine, width: number): "home" | "away" => ((l.x0 + l.x1) / 2 < width / 2 ? "home" : "away");

/** Reads every page of one match into a MatchExtraction. Fields it cannot see stay null or empty. */
export function parseMatchPages(pages: OcrPage[], userTeam = ""): MatchExtraction {
  const stats = { home: emptyStats(), away: emptyStats() };
  let score: ReturnType<typeof parseScoreLine> = null;
  let mode: MatchExtraction["mode"] = null;
  const players: MatchExtraction["players"] = [];
  const events: MatchExtraction["events"] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    const sorted = [...page.lines].sort((a, b) => a.y0 - b.y0);
    for (const line of sorted) {
      const text = line.text.trim();
      if (!text) continue;
      const low = text.toLowerCase();
      if (!mode) {
        if (/division|efootball league/.test(low)) mode = "Division";
        else if (/friendly/.test(low)) mode = "Friendly";
        else if (/co-?op/.test(low)) mode = "Co-op";
        else if (/\btour\b/.test(low)) mode = "Tour";
        else if (/\bevent\b/.test(low)) mode = "Event";
        if (mode && !MATCH_MODES.includes(mode as (typeof MATCH_MODES)[number])) mode = null;
      }

      const stat = parseStatLine(text);
      if (stat) {
        if (stats.home[stat.key] === null) { stats.home[stat.key] = stat.home; stats.away[stat.key] = stat.away; }
        continue;
      }
      if (!score) {
        const sc = parseScoreLine(text);
        if (sc && (sc.home || sc.away)) { score = sc; continue; }
      }
      const rated = parseRatingLine(text);
      if (rated.length) {
        rated.forEach((r, i) => {
          const side = rated.length > 1 ? (i === 0 ? "home" : "away") : sideOf(line, page.width);
          const key = `${side}:${r.name.toLowerCase()}`;
          if (seen.has(key)) return;
          seen.add(key);
          players.push({
            name: r.name, position: r.position, side, minutes: null, goals: 0, assists: 0, gameRating: r.rating,
            passes: null, accuratePasses: null, keyPasses: null, shots: null, shotsOnTarget: null,
            tackles: null, interceptions: null, saves: null, yellow: false, red: false,
          });
        });
        continue;
      }
      for (const g of parseGoalLine(text)) {
        const side = sideOf(line, page.width);
        if (!events.some((e) => e.minute === g.minute && e.player === g.player)) {
          events.push({ minute: g.minute, type: "goal", side, player: g.player, assist: null });
        }
      }
    }
  }

  // Goals from the summary also count for the player, when the names line up.
  for (const e of events) {
    const p = players.find((x) => x.side === e.side && (x.name.toLowerCase().includes(e.player.toLowerCase()) || e.player.toLowerCase().includes(x.name.toLowerCase())));
    if (p) p.goals++;
  }
  events.sort((a, b) => a.minute - b.minute);

  const homeGoals = events.filter((e) => e.side === "home").length;
  const awayGoals = events.filter((e) => e.side === "away").length;
  return {
    mode,
    homeTeam: score?.home || userTeam || "Home",
    awayTeam: score?.away || "Opponent",
    homeScore: score?.homeScore ?? homeGoals,
    awayScore: score?.awayScore ?? awayGoals,
    stats,
    players,
    events,
  };
}

const FORMATION_RE = /\b([345])\s*-\s*(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?(?:\s*-\s*(\d))?\b/;
const PLAYSTYLES_LOW = PLAYER_PLAYSTYLES.map((p) => [p, p.toLowerCase()] as const);

/** Reads squad, Game Plan and manager screens into a SquadExtraction. */
export function parseSquadPages(pages: OcrPage[]): SquadExtraction {
  const players: SquadExtraction["players"] = [];
  const prof: SquadExtraction["managerProficiency"] = [];
  let formation: string | null = null;
  const byName = new Map<string, SquadExtraction["players"][number]>();
  const cardRe = new RegExp(`(?:\\b(${POS_RE})\\b\\s*(\\d{2,3})?|(\\d{2,3})\\s+(${POS_RE})\\b)\\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.' -]{1,32}?)(?:\\s+(\\d{2,3}))?(?=\\s*$|\\s+\\d|\\s+(?:${POS_RE})\\b)`, "g");

  for (const page of pages) {
    const sorted = [...page.lines].sort((a, b) => a.y0 - b.y0);
    let last: SquadExtraction["players"][number] | null = null;
    for (const line of sorted) {
      const text = fixDigits(line.text).replace(/\s+/g, " ").trim();
      if (!text) continue;
      const low = text.toLowerCase();

      const f = text.match(FORMATION_RE);
      if (f && !formation) formation = f.slice(1).filter(Boolean).join("-");

      const team = TEAM_PLAYSTYLES.find((s) => low.includes(s.toLowerCase()));
      if (team) {
        const n = ints(text.slice(low.indexOf(team.toLowerCase()) + team.length));
        if (n.length && n[0] <= 99 && !prof.some((p) => p.playstyle === team)) prof.push({ playstyle: team, value: n[0] });
        continue;
      }

      const lv = text.match(/\bLv\.?\s*(\d{1,2})\s*\/\s*(\d{1,2})/i);
      if (lv && last) { last.level = Number(lv[1]); last.maxLevel = Number(lv[2]); }
      const ps = PLAYSTYLES_LOW.find(([, l]) => low.includes(l));
      if (ps && last && !last.playstyle) last.playstyle = ps[0];

      for (const m of text.matchAll(cardRe)) {
        const position = m[1] ?? m[4];
        const ovr = Number(m[2] ?? m[3] ?? m[6] ?? NaN);
        const name = m[5].trim();
        if (name.length < 3 || /^(lv|level|overall|ovr|max)\b/i.test(name)) continue;
        if (PLAYSTYLES_LOW.some(([, l]) => name.toLowerCase() === l)) continue;
        const key = `${position}:${name.toLowerCase()}`;
        const existing = byName.get(key);
        if (existing) { last = existing; continue; }
        const card = {
          name, position, overall: ovr >= 40 && ovr <= 110 ? ovr : null, cardType: null,
          playstyle: null, level: null, maxLevel: null, skills: [] as string[],
        };
        byName.set(key, card);
        players.push(card);
        last = card;
      }
    }
  }
  return { teamName: null, managerName: null, formation, managerProficiency: prof, players };
}
