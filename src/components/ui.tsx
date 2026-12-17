import type { ReactNode } from "react";
import { ratingColor, ratingDarkText } from "../lib/rating";
import { efhubLink } from "../lib/efhub";
import { roleOf, type PlayerCard, type PlayerMatch, type Position } from "../lib/types";
import { Icon } from "./icons";

export function RatingBadge({ value, size = "md" }: { value: number; size?: "sm" | "md" | "lg" }) {
  if (!value) return <span className={`rating rating-${size} rating-none`} aria-label="No rating">–</span>;
  return (
    <span className={`rating rating-${size}${ratingDarkText(value) ? " dark-text" : ""}`}
      style={{ background: ratingColor(value) }} aria-label={`Rating ${value.toFixed(1)}`}>
      {value.toFixed(1)}
    </span>
  );
}

const CREST_COLORS = ["#2c49e8", "#d9480f", "#128a4c", "#7b2cbf", "#c9301a", "#0b7285", "#b7791f", "#364fc7", "#a61e4d", "#2b8a3e"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
export const initials = (name: string) =>
  name.trim().split(/\s+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

/** Generated team badge: initials on a colour picked from the team name. */
export function Crest({ name, size = 28 }: { name: string; size?: number }) {
  return (
    <span className="crest" aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38, background: CREST_COLORS[hash(name) % CREST_COLORS.length] }}>
      {initials(name)}
    </span>
  );
}

/** Broadcast-style score graphic: the app's signature for every scoreline. */
export function ScoreBug({ home, away, status = "FT", size = "md" }: {
  home: number; away: number; status?: string; size?: "md" | "lg";
}) {
  return (
    <span className={`bug bug-${size}`} role="img" aria-label={`Score ${home} to ${away}, ${status === "FT" ? "full time" : status}`}>
      <b>{home}</b><i aria-hidden="true" /><b>{away}</b>
      {status && <em>{status}</em>}
    </span>
  );
}

/** Flat mark: a pitch drawn in chalk lines. */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 28 28" aria-hidden="true">
      <rect x="1" y="1" width="26" height="26" rx="7" fill="var(--mark-bg)" />
      <g fill="none" stroke="var(--mark-ink)" strokeWidth="1.6">
        <rect x="6" y="8" width="16" height="12" rx="1" />
        <line x1="14" y1="8" x2="14" y2="20" />
        <circle cx="14" cy="14" r="2.6" />
      </g>
    </svg>
  );
}

/** Chalk markings for a turf surface: halfway line, centre circle, both boxes. */
export function TurfLines() {
  return (
    <svg className="turf-lines" viewBox="0 0 600 240" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
        <rect x="8" y="8" width="584" height="224" />
        <line x1="300" y1="8" x2="300" y2="232" />
        <ellipse cx="300" cy="120" rx="46" ry="46" />
        <rect x="8" y="64" width="64" height="112" />
        <rect x="528" y="64" width="64" height="112" />
      </g>
    </svg>
  );
}

/** Card types that get their own marker colour on a card tile. */
const TYPE_KEY: Record<string, string> = { Epic: "epic", "Big Time": "bigtime", "Show Time": "showtime", POTW: "potw", Highlight: "highlight", Legend: "epic" };

/** A Dream Team card: OVR, position, name, playstyle and level. */
export function CardTile({ card, form, children, compact = false }: {
  card: PlayerCard; form?: number | null; children?: ReactNode; compact?: boolean;
}) {
  const type = card.cardType && card.cardType !== "Standard" ? card.cardType : "";
  const lv = card.level && card.maxLevel ? Math.min(1, card.level / card.maxLevel) : null;
  return (
    <article className={`pcard${compact ? " compact" : ""}`} data-type={TYPE_KEY[type] ?? (type ? "other" : undefined)}>
      <div className="pcard-top">
        <b className="pcard-ovr num">{card.overall || "–"}</b>
        <Pos p={card.position} />
        {form ? <span className="pcard-form"><RatingBadge value={Math.round(form * 10) / 10} size="sm" /></span> : null}
      </div>
      <a className="pcard-name" href={`#/player/${encodeURIComponent(card.name)}`}>{card.name}</a>
      <span className="pcard-meta">{card.playstyle || card.club || "Playstyle not set"}</span>
      {lv !== null && (
        <span className="pcard-level" title={`Level ${card.level} of ${card.maxLevel}`}>
          <span className="pcard-level-bar"><span style={{ width: `${lv * 100}%` }} /></span>
          <span className="num">Lv {card.level}/{card.maxLevel}</span>
        </span>
      )}
      <div className="pcard-foot">
        {type ? <span className="pcard-type">{type}</span> : <span className="pcard-type quiet">Standard</span>}
        <span className="pcard-actions">
          <a className="icon-btn sm" href={efhubLink(card.name, card.efhubUrl)} target="_blank" rel="noopener noreferrer"
            aria-label={`${card.name} on efHub (opens in a new tab)`} title={card.efhubUrl ? "Open card on efHub" : "Search on efHub"}>
            <Icon name="external" size={16} />
          </a>
          {children}
        </span>
      </div>
    </article>
  );
}

export function Pos({ p }: { p: Position }) {
  return <span className={`pos ${roleOf(p)}`}>{p}</span>;
}

/** Two-sided comparison bar. The leading side gets its team colour. */
export function StatBar({ label, home, away, suffix = "", lowerIsBetter = false }: {
  label: string; home: number; away: number; suffix?: string; lowerIsBetter?: boolean;
}) {
  const total = home + away || 1;
  const homeWins = lowerIsBetter ? home < away : home > away;
  const awayWins = lowerIsBetter ? away < home : away > home;
  return (
    <div className="statbar">
      <div className="statbar-head">
        <span><span className={`val ${homeWins ? "win home" : ""}`}>{home}{suffix}</span></span>
        <span className="statbar-label">{label}</span>
        <span><span className={`val ${awayWins ? "win away" : ""}`}>{away}{suffix}</span></span>
      </div>
      <div className="statbar-track" aria-hidden="true">
        <div className="statbar-half left"><div className={`fill ${homeWins ? "home" : ""}`} style={{ width: `${(home / total) * 100}%` }} /></div>
        <div className="statbar-half right"><div className={`fill ${awayWins ? "away" : ""}`} style={{ width: `${(away / total) * 100}%` }} /></div>
      </div>
    </div>
  );
}

// Pitch layout: rows from own goal upward; left-to-right order within a row.
const ROW: Record<Position, number> = {
  GK: 0, CB: 1, LB: 1, RB: 1, DMF: 2, CMF: 3, LMF: 3, RMF: 3, AMF: 4, LWF: 5, RWF: 5, SS: 5, CF: 5,
};
const SIDE_ORDER: Record<Position, number> = {
  LB: 0, LMF: 0, LWF: 0, GK: 1, CB: 1, DMF: 1, CMF: 1, AMF: 1, SS: 1, CF: 1, RB: 2, RMF: 2, RWF: 2,
};

export function formationOf(players: PlayerMatch[]): string {
  const starters = [...players].sort((a, b) => b.minutes - a.minutes).slice(0, 11);
  const counts = new Map<number, number>();
  for (const p of starters) if (p.position !== "GK") counts.set(ROW[p.position], (counts.get(ROW[p.position]) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c).join("-");
}

export function Pitch({ players, onPick }: { players: PlayerMatch[]; onPick: (p: PlayerMatch) => void }) {
  const starters = [...players].sort((a, b) => b.minutes - a.minutes).slice(0, 11);
  const rows = new Map<number, PlayerMatch[]>();
  for (const p of starters) rows.set(ROW[p.position], [...(rows.get(ROW[p.position]) ?? []), p]);
  const used = [...rows.keys()].sort((a, b) => a - b);

  return (
    <div className="pitch">
      <div className="pitch-lines" aria-hidden="true" />
      <div className="pitch-box top" aria-hidden="true" />
      <div className="pitch-box bottom" aria-hidden="true" />
      {used.map((row, ri) => {
        const line = rows.get(row)!.sort((a, b) => SIDE_ORDER[a.position] - SIDE_ORDER[b.position]);
        const y = 89 - (ri / Math.max(1, used.length - 1)) * 76;
        return line.map((p, i) => (
          <button
            key={p.name + i}
            className="pitch-player"
            style={{ left: `${((i + 1) / (line.length + 1)) * 100}%`, top: `${y}%` }}
            onClick={() => onPick(p)}
            aria-label={`${p.name}, ${p.position}, rating ${p.rating.toFixed(1)}`}
          >
            <span className="pitch-shirt">{p.position}<RatingBadge value={p.rating} size="sm" /></span>
            <span className="pitch-name">{shortName(p.name)}</span>
            {(p.goals > 0 || p.assists > 0 || p.yellow || p.red) && (
              <span className="pitch-tags" aria-hidden="true">
                {Array.from({ length: p.goals }, (_, k) => <Icon key={"g" + k} name="ball" size={13} />)}
                {Array.from({ length: p.assists }, (_, k) => <Icon key={"a" + k} name="assist" size={13} />)}
                {p.yellow && <Icon name="card" size={13} color="#f5c400" />}
                {p.red && <Icon name="card" size={13} color="#e03b24" />}
              </span>
            )}
          </button>
        ));
      })}
    </div>
  );
}

const PARTICLES = new Set(["van", "von", "de", "da", "di", "del", "der", "dos", "le", "la", "ter", "mac", "el", "al"]);
/** "Virgil van Dijk" -> "van Dijk", "Vinicius Junior" -> "Vinicius Jr." */
export const shortName = (n: string) => {
  const parts = n.trim().split(/\s+/);
  if (parts.length < 2) return n;
  const last = parts[parts.length - 1];
  if (/^(junior|jr\.?)$/i.test(last)) return `${parts[0]} Jr.`;
  const prev = parts[parts.length - 2];
  return PARTICLES.has(prev.toLowerCase()) ? `${prev} ${last}` : last;
};

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
export const fmtDay = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
};
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
