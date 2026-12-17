import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Empty, Pitch, RatingBadge, StatBar, fmtDate } from "../components/ui";
import { actions, useStore } from "../lib/store";
import { PLAYER_STAT_LABELS, TEAM_STAT_LABELS, type Match, type PlayerMatch, type PlayerStats, type TeamStats } from "../lib/types";

type Tab = "details" | "stats" | "lineups" | "players";

const STAT_ORDER: (keyof TeamStats)[] = [
  "possession", "shots", "shotsOnTarget", "passes", "successfulPasses", "crosses",
  "tackles", "interceptions", "saves", "corners", "freeKicks", "fouls", "offsides",
];

const SHORT: Record<keyof PlayerStats, string> = {
  passes: "Pass", accuratePasses: "Acc", keyPasses: "KP", shots: "Sh", shotsOnTarget: "SoT",
  tackles: "Tkl", interceptions: "Int", saves: "Sv",
};
const COLS = Object.keys(SHORT) as (keyof PlayerStats)[];

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default function MatchPage() {
  const { id } = useParams();
  const { matches } = useStore();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("details");
  const [side, setSide] = useState<"home" | "away" | null>(null);
  const [picked, setPicked] = useState<PlayerMatch | null>(null);
  const m = matches.find((x) => x.id === id);
  if (!m) return <Empty title="Match not found"><Link to="/" className="btn">Back</Link></Empty>;

  const lineupSide = side ?? m.userSide;
  const motm = [...m.players].sort((a, b) => b.rating - a.rating)[0];
  const scorers = (s: "home" | "away") =>
    m.events.filter((e) => e.side === s && (e.type === "goal" || e.type === "own_goal"))
      .map((e, i) => <div key={i}>{e.player}{e.type === "own_goal" ? " (OG)" : ""} {e.minute}'</div>);

  return (
    <div className="page">
      <section className="scoreboard card">
        <div className="sb-meta">{m.competition} · {fmtDate(m.date)}</div>
        <div className="sb-main">
          <div className={`sb-team ${m.userSide === "home" ? "me" : ""}`}>{m.home.name}</div>
          <div className="sb-score">{m.home.score} <span>-</span> {m.away.score}</div>
          <div className={`sb-team ${m.userSide === "away" ? "me" : ""}`}>{m.away.name}</div>
        </div>
        <div className="sb-scorers"><div>{scorers("home")}</div><div>{scorers("away")}</div></div>
        {motm && (
          <button className="motm" onClick={() => setPicked(motm)}>
            <span className="muted">Player of the match</span> <b>{motm.name}</b> <RatingBadge value={motm.rating} size="sm" />
          </button>
        )}
      </section>

      <div className="tabs" role="tablist">
        {(["details", "stats", "lineups", "players"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {{ details: "Details", stats: "Statistics", lineups: "Lineups", players: "Player stats" }[t]}
          </button>
        ))}
      </div>

      {tab === "details" && <Details m={m} />}
      {tab === "stats" && (
        <section className="card">
          {STAT_ORDER.map((k) => (
            <StatBar key={k} label={TEAM_STAT_LABELS[k]} home={m.stats.home[k]} away={m.stats.away[k]}
              suffix={k === "possession" ? "%" : ""} lowerIsBetter={k === "fouls" || k === "offsides"} />
          ))}
          <StatBar label="Pass accuracy" suffix="%"
            home={pct(m.stats.home.successfulPasses, m.stats.home.passes)}
            away={pct(m.stats.away.successfulPasses, m.stats.away.passes)} />
        </section>
      )}
      {tab === "lineups" && (
        <section className="card">
          <div className="seg">
            <button className={lineupSide === "home" ? "active" : ""} onClick={() => setSide("home")}>{m.home.name}</button>
            <button className={lineupSide === "away" ? "active" : ""} onClick={() => setSide("away")}>{m.away.name}</button>
          </div>
          <Pitch players={m.players.filter((p) => p.side === lineupSide)} onPick={setPicked} />
          <Subs players={m.players.filter((p) => p.side === lineupSide)} onPick={setPicked} />
        </section>
      )}
      {tab === "players" && <PlayerTable m={m} onPick={setPicked} />}

      <div className="row">
        <Link className="btn" to={`/match/${m.id}/edit`}>Edit match</Link>
        <button className="btn danger" onClick={() => { if (confirm("Delete this match?")) { actions.deleteMatch(m.id); nav("/"); } }}>Delete</button>
      </div>

      {picked && <PlayerSheet p={picked} onClose={() => setPicked(null)} />}
    </div>
  );
}

function Details({ m }: { m: Match }) {
  if (m.events.length === 0) return <section className="card muted">No events recorded.</section>;
  const icon = { goal: "⚽", own_goal: "⚽", yellow: "🟨", red: "🟥" };
  return (
    <section className="card timeline">
      {m.events.map((e, i) => (
        <div key={i} className={`tl-row ${e.side}`}>
          <span className="tl-min">{e.minute}'</span>
          <span className="tl-icon" aria-label={e.type}>{icon[e.type]}</span>
          <span className="tl-body">
            <b>{e.player}{e.type === "own_goal" ? " (OG)" : ""}</b>
            {e.assist && <small className="muted">Assist: {e.assist}</small>}
          </span>
        </div>
      ))}
    </section>
  );
}

function Subs({ players, onPick }: { players: PlayerMatch[]; onPick: (p: PlayerMatch) => void }) {
  const subs = [...players].sort((a, b) => b.minutes - a.minutes).slice(11);
  if (subs.length === 0) return null;
  return (
    <>
      <h3 className="sub-h">Substitutes</h3>
      <ul className="plist">
        {subs.map((p) => (
          <li key={p.name}>
            <button onClick={() => onPick(p)}>
              <span className="pos">{p.position}</span>{p.name}<small className="muted">{p.minutes}'</small>
              <RatingBadge value={p.rating} size="sm" />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

type SortKey = "rating" | "goals" | "assists" | keyof PlayerStats;

function PlayerTable({ m, onPick }: { m: Match; onPick: (p: PlayerMatch) => void }) {
  const [sortKey, setSortKey] = useState<SortKey>("rating");
  const val = (p: PlayerMatch) => (sortKey === "rating" || sortKey === "goals" || sortKey === "assists" ? p[sortKey] : p.stats[sortKey]);
  const rows = [...m.players].sort((a, b) => val(b) - val(a));
  const th = (k: SortKey, label: string, title?: string) => (
    <th key={k}><button className={sortKey === k ? "active" : ""} title={title} onClick={() => setSortKey(k)}>{label}</button></th>
  );
  return (
    <section className="card table-wrap">
      <table className="ptable">
        <thead>
          <tr>
            <th className="left">Player</th>
            {th("rating", "Rating")}{th("goals", "G", "Goals")}{th("assists", "A", "Assists")}
            {COLS.map((c) => th(c, SHORT[c], PLAYER_STAT_LABELS[c]))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.side + p.name} className={p.side === m.userSide ? "me" : ""}>
              <td className="left"><button className="linkish" onClick={() => onPick(p)}><span className="pos">{p.position}</span>{p.name}</button></td>
              <td><RatingBadge value={p.rating} size="sm" /></td>
              <td>{p.goals || ""}</td>
              <td>{p.assists || ""}</td>
              {COLS.map((c) => <td key={c} className={p.estimated.includes(c) ? "est" : ""}>{p.stats[c]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Grey italic numbers are estimated from team totals. eFootball does not show them per player.</p>
    </section>
  );
}

function PlayerSheet({ p, onClose }: { p: PlayerMatch; onClose: () => void }) {
  const acc = pct(p.stats.accuratePasses, p.stats.passes);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet card" role="dialog" aria-modal="true" aria-label={p.name} onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <h2>{p.name}</h2>
            <span className="muted">{p.position} · {p.minutes}' played</span>
          </div>
          <RatingBadge value={p.rating} size="lg" />
        </div>
        {p.gameRating ? <p className="muted small">In-game rating {p.gameRating.toFixed(1)} · eFScore rating {p.rating.toFixed(1)}</p> : null}
        <div className="sheet-grid">
          <div><b>{p.goals}</b><span>Goals</span></div>
          <div><b>{p.assists}</b><span>Assists</span></div>
          {COLS.map((c) => (
            <div key={c} className={p.estimated.includes(c) ? "est" : ""}>
              <b>{p.stats[c]}{c === "accuratePasses" ? ` (${acc}%)` : ""}</b>
              <span>{PLAYER_STAT_LABELS[c]}{p.estimated.includes(c) ? " · est." : ""}</span>
            </div>
          ))}
        </div>
        <div className="row">
          <Link className="btn" to={`/player/${encodeURIComponent(p.name)}`}>Season profile</Link>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
