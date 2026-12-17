import type { ReactNode } from "react";
import { ratingColor } from "../lib/rating";
import type { PlayerMatch, Position } from "../lib/types";

export function RatingBadge({ value, size = "md" }: { value: number; size?: "sm" | "md" | "lg" }) {
  if (!value) return <span className={`rating rating-${size} rating-none`}>–</span>;
  return (
    <span className={`rating rating-${size}`} style={{ background: ratingColor(value) }} aria-label={`Rating ${value.toFixed(1)}`}>
      {value.toFixed(1)}
    </span>
  );
}

/** Two-sided comparison bar, Sofascore style. Higher side is highlighted. */
export function StatBar({ label, home, away, suffix = "", lowerIsBetter = false }: {
  label: string; home: number; away: number; suffix?: string; lowerIsBetter?: boolean;
}) {
  const total = home + away || 1;
  const homeWins = lowerIsBetter ? home < away : home > away;
  const awayWins = lowerIsBetter ? away < home : away > home;
  return (
    <div className="statbar">
      <div className="statbar-head">
        <span className={homeWins ? "win home" : ""}>{home}{suffix}</span>
        <span className="statbar-label">{label}</span>
        <span className={awayWins ? "win away" : ""}>{away}{suffix}</span>
      </div>
      <div className="statbar-track">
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

export function Pitch({ players, onPick }: { players: PlayerMatch[]; onPick: (p: PlayerMatch) => void }) {
  // Starters = the 11 with most minutes.
  const starters = [...players].sort((a, b) => b.minutes - a.minutes).slice(0, 11);
  const rows = new Map<number, PlayerMatch[]>();
  for (const p of starters) rows.set(ROW[p.position], [...(rows.get(ROW[p.position]) ?? []), p]);
  const used = [...rows.keys()].sort((a, b) => a - b);

  return (
    <div className="pitch">
      <div className="pitch-lines" aria-hidden />
      {used.map((row, ri) => {
        const line = rows.get(row)!.sort((a, b) => SIDE_ORDER[a.position] - SIDE_ORDER[b.position]);
        const y = 90 - (ri / Math.max(1, used.length - 1)) * 78;
        return line.map((p, i) => (
          <button
            key={p.name + i}
            className="pitch-player"
            style={{ left: `${((i + 1) / (line.length + 1)) * 100}%`, top: `${y}%` }}
            onClick={() => onPick(p)}
          >
            <span className="pitch-dot">{p.position}</span>
            <RatingBadge value={p.rating} size="sm" />
            <span className="pitch-name">{shortName(p.name)}</span>
            {p.goals > 0 && <span className="pitch-icon" title={`${p.goals} goal(s)`}>⚽{p.goals > 1 ? p.goals : ""}</span>}
          </button>
        ));
      })}
    </div>
  );
}

export const shortName = (n: string) => {
  const parts = n.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : n;
};

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
