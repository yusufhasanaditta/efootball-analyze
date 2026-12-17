import { roleOf, TEAM_PLAYSTYLES, type Manager, type PlayerCard, type Position, type TeamPlaystyle } from "./types";

/** A formation slot: the position and where it sits (x across, y from own goal 0 to attack 1). */
export interface Slot { pos: Position; x: number; y: number }

const row = (y: number, ...ps: Position[]): Slot[] =>
  ps.map((pos, i) => ({ pos, y, x: ps.length === 1 ? 0.5 : 0.12 + (0.76 * i) / (ps.length - 1) }));
const GK = row(0.06, "GK");

export const FORMATIONS: Record<string, Slot[]> = {
  "4-3-3": [...GK, ...row(0.26, "LB", "CB", "CB", "RB"), ...row(0.52, "CMF", "DMF", "CMF"), ...row(0.8, "LWF", "CF", "RWF")],
  "4-2-3-1": [...GK, ...row(0.26, "LB", "CB", "CB", "RB"), ...row(0.45, "DMF", "DMF"), ...row(0.66, "LMF", "AMF", "RMF"), ...row(0.86, "CF")],
  "4-4-2": [...GK, ...row(0.26, "LB", "CB", "CB", "RB"), ...row(0.54, "LMF", "CMF", "CMF", "RMF"), ...row(0.82, "CF", "CF")],
  "4-1-2-1-2": [...GK, ...row(0.26, "LB", "CB", "CB", "RB"), ...row(0.42, "DMF"), ...row(0.56, "CMF", "CMF"), ...row(0.7, "AMF"), ...row(0.86, "CF", "CF")],
  "4-2-1-3": [...GK, ...row(0.26, "LB", "CB", "CB", "RB"), ...row(0.46, "DMF", "DMF"), ...row(0.64, "AMF"), ...row(0.84, "LWF", "CF", "RWF")],
  "3-5-2": [...GK, ...row(0.24, "CB", "CB", "CB"), ...row(0.5, "LMF", "CMF", "DMF", "CMF", "RMF"), ...row(0.82, "CF", "CF")],
  "3-4-3": [...GK, ...row(0.24, "CB", "CB", "CB"), ...row(0.52, "LMF", "CMF", "CMF", "RMF"), ...row(0.82, "LWF", "CF", "RWF")],
  "3-4-2-1": [...GK, ...row(0.24, "CB", "CB", "CB"), ...row(0.48, "LMF", "CMF", "CMF", "RMF"), ...row(0.7, "AMF", "AMF"), ...row(0.88, "CF")],
  "5-3-2": [...GK, ...row(0.26, "LB", "CB", "CB", "CB", "RB"), ...row(0.54, "CMF", "DMF", "CMF"), ...row(0.82, "CF", "CF")],
};
export const FORMATION_NAMES = Object.keys(FORMATIONS);

/** Positions that can cover a slot, best first. */
const COVER: Record<Position, Position[]> = {
  GK: ["GK"],
  CB: ["CB", "DMF"],
  LB: ["LB", "LMF", "CB"],
  RB: ["RB", "RMF", "CB"],
  DMF: ["DMF", "CMF", "CB"],
  CMF: ["CMF", "DMF", "AMF"],
  LMF: ["LMF", "LWF", "LB", "CMF"],
  RMF: ["RMF", "RWF", "RB", "CMF"],
  AMF: ["AMF", "SS", "CMF"],
  LWF: ["LWF", "LMF", "SS"],
  RWF: ["RWF", "RMF", "SS"],
  SS: ["SS", "AMF", "CF"],
  CF: ["CF", "SS"],
};

export interface Placed { slot: Slot; card: PlayerCard | null; natural: boolean }

/** Fill the formation from the squad: natural positions first, highest OVR first, then cover. */
export function pickXI(cards: PlayerCard[], formation: string): Placed[] {
  const slots = FORMATIONS[formation] ?? FORMATIONS["4-3-3"];
  const pool = [...cards].sort((a, b) => b.overall - a.overall);
  const used = new Set<string>();
  const out: Placed[] = slots.map((slot) => ({ slot, card: null, natural: false }));
  for (let pass = 0; pass < 4; pass++) {
    for (const p of out) {
      if (p.card) continue;
      const want = COVER[p.slot.pos][pass];
      if (!want) continue;
      const hit = pool.find((c) => !used.has(c.id) && c.position === want);
      if (hit) { used.add(hit.id); p.card = hit; p.natural = pass === 0; }
    }
  }
  return out;
}

/**
 * Player playstyles that suit each team playstyle. A rule of thumb from how the
 * styles play in eFootball, used for suggestions only.
 */
export const STYLE_FIT: Record<TeamPlaystyle, string[]> = {
  "Possession Game": ["Orchestrator", "Creative Playmaker", "Hole Player", "Classic No. 10", "Build Up", "Deep-Lying Forward", "Roaming Flank", "Offensive Full-back"],
  "Quick Counter": ["Goal Poacher", "Prolific Winger", "Box-to-Box", "Dummy Runner", "Hole Player", "The Destroyer", "Offensive Full-back", "Extra Frontman"],
  "Long Ball Counter": ["Target Man", "Goal Poacher", "Deep-Lying Forward", "Anchor Man", "The Destroyer", "Defensive Full-back", "Build Up", "Defensive Goalkeeper"],
  "Out Wide": ["Cross Specialist", "Prolific Winger", "Roaming Flank", "Target Man", "Fox in the Box", "Offensive Full-back", "Full-back Finisher"],
  "Long Ball": ["Target Man", "Fox in the Box", "Deep-Lying Forward", "Box-to-Box", "The Destroyer", "Anchor Man", "Defensive Full-back"],
  "Overload": ["Creative Playmaker", "Hole Player", "Roaming Flank", "Box-to-Box", "Extra Frontman", "Full-back Finisher", "Offensive Full-back"],
};

export const fitsStyle = (card: PlayerCard, style: TeamPlaystyle) =>
  !!card.playstyle && STYLE_FIT[style].includes(card.playstyle);

export const isTeamPlaystyle = (s: string | undefined): s is TeamPlaystyle =>
  !!s && (TEAM_PLAYSTYLES as readonly string[]).includes(s);

/** The manager's best team playstyle by proficiency, falling back to the listed one. */
export function bestStyle(m: Manager): { style: TeamPlaystyle; value?: number } | null {
  const entries = Object.entries(m.proficiency ?? {}).filter(([k, v]) => isTeamPlaystyle(k) && typeof v === "number") as [TeamPlaystyle, number][];
  if (entries.length) {
    const [style, value] = entries.sort((a, b) => b[1] - a[1])[0];
    return { style, value };
  }
  return isTeamPlaystyle(m.playstyle) ? { style: m.playstyle } : null;
}

export interface Suggestion { tone: "good" | "tip" | "warn"; text: string }

/** Squad advice from the user's own cards, manager and match ratings. */
export function suggestions(opts: {
  xi: Placed[];
  bench: PlayerCard[];
  manager?: Manager;
  style?: TeamPlaystyle;
  formAvg: (name: string) => number | null;
}): Suggestion[] {
  const { xi, bench, manager, style, formAvg } = opts;
  const out: Suggestion[] = [];

  if (manager && style) {
    const prof = manager.proficiency?.[style];
    const best = bestStyle(manager);
    if (typeof prof === "number" && best?.value !== undefined && best.style !== style && best.value - prof >= 8)
      out.push({ tone: "warn", text: `${manager.name} is ${prof} in ${style} but ${best.value} in ${best.style}. Switch style, or pick a manager stronger in ${style}.` });
    else if (typeof prof === "number" && prof >= 85)
      out.push({ tone: "good", text: `${manager.name} is ${prof} in ${style}: your players get the full proficiency boost.` });
  }

  const empty = xi.filter((p) => !p.card);
  if (empty.length) out.push({ tone: "warn", text: `No player for ${empty.map((p) => p.slot.pos).join(", ")} in this formation. Add one or try another formation.` });
  const covering = xi.filter((p) => p.card && !p.natural);
  if (covering.length)
    out.push({ tone: "tip", text: `Playing out of position: ${covering.map((p) => `${p.card!.name} (${p.card!.position} at ${p.slot.pos})`).join(", ")}.` });

  if (style) {
    const starters = xi.flatMap((p) => (p.card ? [p.card] : []));
    const misfits = starters.filter((c) => c.playstyle && !fitsStyle(c, style));
    for (const c of misfits.slice(0, 3)) {
      const alt = bench.find((b) => roleOf(b.position) === roleOf(c.position) && fitsStyle(b, style) && b.overall >= c.overall - 3);
      if (alt) out.push({ tone: "tip", text: `${alt.name} (${alt.playstyle}) suits ${style} better than ${c.name} (${c.playstyle}).` });
    }
  }

  // In-form bench player rated clearly above a starter in the same line.
  for (const b of bench) {
    const bf = formAvg(b.name);
    if (bf === null) continue;
    const weaker = xi.find((p) => p.card && roleOf(p.card.position) === roleOf(b.position) && (formAvg(p.card.name) ?? 99) + 0.5 <= bf);
    if (weaker?.card) { out.push({ tone: "tip", text: `${b.name} averages ${bf.toFixed(1)} from the bench. Try them over ${weaker.card.name} (${formAvg(weaker.card.name)!.toFixed(1)}).` }); break; }
  }

  const growable = [...xi.flatMap((p) => (p.card ? [p.card] : [])), ...bench].filter((c) => c.level && c.maxLevel && c.level < c.maxLevel);
  if (growable.length)
    out.push({ tone: "tip", text: `${growable.length} ${growable.length === 1 ? "player can" : "players can"} still level up: ${growable.slice(0, 3).map((c) => `${c.name} (Lv ${c.level}/${c.maxLevel})`).join(", ")}.` });

  return out;
}
