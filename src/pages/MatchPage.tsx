import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Icon } from "../components/icons";
import { BarList, HeatPitch, MomentumChart, RadarChart, ThirdsBar } from "../components/charts";
import { Crest, Empty, Pitch, Pos, RatingBadge, StatBar, fmtDate, formationOf, shortName } from "../components/ui";
import { ratingColor } from "../lib/rating";
import { actions, useStore } from "../lib/store";
import { PLAYER_STAT_LABELS, TEAM_STAT_LABELS, type Match, type MatchEvent, type PlayerMatch, type PlayerStats, type TeamStats } from "../lib/types";

type Tab = "details" | "stats" | "analysis" | "lineups" | "players";
const TAB_LABEL: Record<Tab, string> = { details: "Details", stats: "Statistics", analysis: "Analysis", lineups: "Lineups", players: "Player stats" };

const GROUPS: { title: string; keys: (keyof TeamStats)[] }[] = [
  { title: "Match overview", keys: ["possession", "shots", "corners", "fouls"] },
  { title: "Shots", keys: ["shots", "shotsOnTarget"] },
  { title: "Passes", keys: ["passes", "successfulPasses", "crosses"] },
  { title: "Defending", keys: ["tackles", "interceptions", "saves"] },
  { title: "Other", keys: ["freeKicks", "offsides"] },
];
const LOWER_BETTER = new Set<keyof TeamStats>(["fouls", "offsides"]);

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
  if (!m) return <Empty title="Match not found"><Link to="/" className="btn">Back to matches</Link></Empty>;

  const lineupSide = side ?? m.userSide;
  const motm = [...m.players].sort((a, b) => b.rating - a.rating)[0];
  const goals = (s: "home" | "away") =>
    m.events.filter((e) => e.side === s && (e.type === "goal" || e.type === "own_goal"));

  return (
    <div className="page">
      <div className="row-between">
        <button className="btn ghost sm" onClick={() => nav(-1)}><Icon name="back" size={18} />Back</button>
        <div className="row">
          <Link className="btn sm" to={`/match/${m.id}/edit`}><Icon name="edit" size={16} />Edit</Link>
          <button className="btn sm danger" onClick={() => { if (confirm("Delete this match? This cannot be undone.")) { actions.deleteMatch(m.id); nav("/"); } }}>
            <Icon name="trash" size={16} />Delete
          </button>
        </div>
      </div>

      <section className="panel">
        <div className="mh">
          <div className="mh-meta"><span>{m.competition}</span><span aria-hidden="true">·</span><span>{fmtDate(m.date)}</span></div>
          <div className="mh-main">
            <div className="mh-team">
              <Crest name={m.home.name} size={56} />
              {m.home.name}
              <small className="chip blue" style={m.userSide === "home" ? undefined : { visibility: "hidden" }}>You</small>
            </div>
            <div>
              <div className="mh-score" aria-label={`Score ${m.home.score} to ${m.away.score}`}>{m.home.score}<span>-</span>{m.away.score}</div>
              <span className="mh-status">Full time</span>
            </div>
            <div className="mh-team">
              <Crest name={m.away.name} size={56} />
              {m.away.name}
              <small className="chip blue" style={m.userSide === "away" ? undefined : { visibility: "hidden" }}>You</small>
            </div>
          </div>
          <div className="mh-scorers">
            {(["home", "away"] as const).map((s) => (
              <div key={s}>
                {goals(s).map((e, i) => (
                  <div key={i}>{s === "away" && <Icon name="ball" size={13} />}{e.player}{e.type === "own_goal" ? " (OG)" : ""} {e.minute}'{s === "home" && <Icon name="ball" size={13} />}</div>
                ))}
              </div>
            ))}
          </div>
        </div>
        {motm && (
          <button className="motm" onClick={() => setPicked(motm)}>
            <Icon name="star" size={20} />
            <span style={{ flex: 1 }}><span className="muted small">Player of the match</span><br /><b>{motm.name}</b></span>
            <RatingBadge value={motm.rating} />
          </button>
        )}
      </section>

      <section className="panel">
        <div className="tabs" role="tablist" aria-label="Match sections">
          {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
            <button key={t} role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls="match-tabpanel"
              className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>
        <div id="match-tabpanel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "details" && <Details m={m} />}
          {tab === "stats" && <Stats m={m} />}
          {tab === "analysis" && <Analysis m={m} onPick={setPicked} />}
          {tab === "lineups" && (
            <>
              <div className="lineup-head">
                <div className="seg" role="group" aria-label="Team">
                  {(["home", "away"] as const).map((s) => (
                    <button key={s} className={lineupSide === s ? "active" : ""} aria-pressed={lineupSide === s} onClick={() => setSide(s)}>
                      <Crest name={m[s].name} size={18} />{m[s].name}
                    </button>
                  ))}
                </div>
                <span className="chip">{formationOf(m.players.filter((p) => p.side === lineupSide)) || "–"}</span>
              </div>
              <Pitch players={m.players.filter((p) => p.side === lineupSide)} onPick={setPicked} />
              <Subs players={m.players.filter((p) => p.side === lineupSide)} onPick={setPicked} />
            </>
          )}
          {tab === "players" && <PlayerTable m={m} onPick={setPicked} />}
        </div>
      </section>

      {picked && <PlayerSheet p={picked} m={m} onClose={() => setPicked(null)} />}
    </div>
  );
}

function Stats({ m }: { m: Match }) {
  return (
    <>
      {GROUPS.map((g) => (
        <div className="stat-group" key={g.title}>
          <h4>{g.title}</h4>
          {g.keys.map((k) => (
            <StatBar key={k} label={TEAM_STAT_LABELS[k]} home={m.stats.home[k]} away={m.stats.away[k]}
              suffix={k === "possession" ? "%" : ""} lowerIsBetter={LOWER_BETTER.has(k)} />
          ))}
          {g.title === "Passes" && (
            <StatBar label="Pass accuracy" suffix="%"
              home={pct(m.stats.home.successfulPasses, m.stats.home.passes)}
              away={pct(m.stats.away.successfulPasses, m.stats.away.passes)} />
          )}
        </div>
      ))}
    </>
  );
}

function EventIcon({ e }: { e: MatchEvent }) {
  const cls = e.type === "yellow" ? "yellow" : e.type === "red" ? "red" : "goal";
  const label = { goal: "Goal", own_goal: "Own goal", yellow: "Yellow card", red: "Red card" }[e.type];
  return (
    <span className={`tl-ico ${cls}`} role="img" aria-label={label}>
      <Icon name={e.type === "yellow" || e.type === "red" ? "card" : "ball"} size={15} />
    </span>
  );
}

const share = (a: number, b: number) => (a + b > 0 ? a / (a + b) : 0.5);
const ratio = (a: number, b: number) => (b > 0 ? Math.min(1, a / b) : 0);

/** Each axis 0–1. Shares compare the two teams; ratios are the team's own accuracy. */
function teamProfile(me: TeamStats, them: TeamStats): number[] {
  return [
    me.possession / 100,
    share(me.shots, them.shots),
    ratio(me.shotsOnTarget, me.shots),
    ratio(me.successfulPasses, me.passes),
    share(me.tackles + me.interceptions, them.tackles + them.interceptions),
    1 - share(me.fouls, them.fouls),
  ];
}
const PROFILE_AXES = ["Possession", "Shot share", "Shot accuracy", "Pass accuracy", "Ball winning", "Discipline"];

function Analysis({ m, onPick }: { m: Match; onPick: (p: PlayerMatch) => void }) {
  const opp = m.userSide === "home" ? "away" : "home";
  const userName = m[m.userSide].name, oppName = m[opp].name;
  const userColor = `var(--${m.userSide})`, oppColor = `var(--${opp})`;
  const [heatSide, setHeatSide] = useState<"user" | "opp">("user");
  const mine = m.players.filter((p) => p.side === m.userSide && p.minutes > 0).sort((a, b) => b.rating - a.rating);
  const mv = m.movement;
  return (
    <div className="analysis">
      <section className="a-block">
        <h3>Attack momentum</h3>
        {mv ? (
          <>
            <p className="muted small">Where the play was, read from the radar in your screen recording ({mv.samples} frames). Bars above the line: {userName} pushing forward.</p>
            <MomentumChart mv={mv} userColor={userColor} oppColor={oppColor} userName={userName} oppName={oppName} />
          </>
        ) : (
          <div className="unlock">
            <Icon name="capture" size={22} />
            <div>
              <b>Unlock momentum and heatmaps</b>
              <p className="muted small">Record your phone screen while you play, then upload the video on Capture. eFScore reads the radar to track how both teams moved.</p>
              <Link className="btn sm primary" to="/capture">Upload a recording</Link>
            </div>
          </div>
        )}
      </section>

      {mv && (
        <section className="a-block">
          <div className="row-between">
            <h3>Heatmap</h3>
            <div className="seg sm" role="group" aria-label="Heatmap team">
              <button className={heatSide === "user" ? "active" : ""} aria-pressed={heatSide === "user"} onClick={() => setHeatSide("user")}>{userName}</button>
              <button className={heatSide === "opp" ? "active" : ""} aria-pressed={heatSide === "opp"} onClick={() => setHeatSide("opp")}>{oppName}</button>
            </div>
          </div>
          <HeatPitch
            cells={heatSide === "user" ? mv.heat.user : mv.heat.opp}
            color={heatSide === "user" ? userColor : oppColor}
            flip={heatSide === "opp"}
            label={`Heatmap of ${heatSide === "user" ? userName : oppName} positions across the match`} />
          <h3 className="mt">Territory · {userName}</h3>
          <ThirdsBar thirds={mv.thirds} color={userColor} />
        </section>
      )}

      <div className="a-grid">
        <section className="a-block">
          <h3>Team profile</h3>
          <RadarChart axes={PROFILE_AXES}
            label={`Team profile. ${PROFILE_AXES.map((a, i) => `${a}: ${userName} ${Math.round(teamProfile(m.stats[m.userSide], m.stats[opp])[i] * 100)}, ${oppName} ${Math.round(teamProfile(m.stats[opp], m.stats[m.userSide])[i] * 100)}`).join("; ")}`}
            series={[
              { name: userName, color: userColor, values: teamProfile(m.stats[m.userSide], m.stats[opp]) },
              { name: oppName, color: oppColor, values: teamProfile(m.stats[opp], m.stats[m.userSide]), dashed: true },
            ]} />
        </section>
        <section className="a-block">
          <h3>Ratings · {userName}</h3>
          <BarList max={10} format={(v) => v.toFixed(1)}
            items={mine.map((p) => ({
              key: p.name,
              label: <button className="linkish" onClick={() => onPick(p)}><Pos p={p.position} /> {shortName(p.name)}</button>,
              value: p.rating,
              color: ratingColor(p.rating),
            }))} />
        </section>
      </div>
    </div>
  );
}

function Details({ m }: { m: Match }) {
  if (m.events.length === 0) return <div className="empty muted">No events recorded for this match.</div>;
  const events = [...m.events].sort((a, b) => a.minute - b.minute);
  const rows: ReactNode[] = [];
  let shownHT = false;
  let h = 0, a = 0;
  events.forEach((e, i) => {
    if (!shownHT && e.minute > 45) {
      rows.push(<div key="ht" className="tl-break">HT {h} - {a}</div>);
      shownHT = true;
    }
    if (e.type === "goal") e.side === "home" ? h++ : a++;
    if (e.type === "own_goal") e.side === "home" ? a++ : h++;
    const body = (
      <>
        <EventIcon e={e} />
        <span className="who">
          <b>{e.player}{e.type === "own_goal" ? " (OG)" : ""}</b>
          {e.assist && <small>Assist: {e.assist}</small>}
        </span>
      </>
    );
    rows.push(
      <div key={i} className="tl-row">
        <span className={`tl-side home`}>{e.side === "home" && body}</span>
        <span className="tl-min">{e.minute}'</span>
        <span className="tl-side">{e.side === "away" && body}</span>
      </div>,
    );
  });
  rows.push(<div key="ft" className="tl-break">FT {m.home.score} - {m.away.score}</div>);
  return <div>{rows}</div>;
}

function Subs({ players, onPick }: { players: PlayerMatch[]; onPick: (p: PlayerMatch) => void }) {
  const subs = [...players].sort((a, b) => b.minutes - a.minutes).slice(11);
  if (subs.length === 0) return null;
  return (
    <>
      <div className="day-h">Substitutes</div>
      <ul className="mini">
        {subs.map((p) => (
          <li key={p.name}>
            <button className="mini-row" onClick={() => onPick(p)}>
              <Pos p={p.position} />
              <span className="grow"><b>{p.name}</b><small>{p.minutes}' played</small></span>
              <RatingBadge value={p.rating} size="sm" />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

type SortKey = "rating" | "goals" | "assists" | "minutes" | keyof PlayerStats;

function PlayerTable({ m, onPick }: { m: Match; onPick: (p: PlayerMatch) => void }) {
  const [sortKey, setSortKey] = useState<SortKey>("rating");
  const [filter, setFilter] = useState<"all" | "home" | "away">("all");
  const val = (p: PlayerMatch) =>
    sortKey === "rating" || sortKey === "goals" || sortKey === "assists" || sortKey === "minutes" ? p[sortKey] : p.stats[sortKey];
  const rows = m.players.filter((p) => filter === "all" || p.side === filter).sort((a, b) => val(b) - val(a));
  const th = (k: SortKey, label: string, title?: string) => (
    <th key={k} aria-sort={sortKey === k ? "descending" : undefined}>
      <button title={title} onClick={() => setSortKey(k)}>{label}</button>
    </th>
  );
  return (
    <>
      <div className="lineup-head">
        <div className="seg" role="group" aria-label="Filter team">
          {(["all", "home", "away"] as const).map((f) => (
            <button key={f} className={filter === f ? "active" : ""} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? "Both" : m[f].name}
            </button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th className="left">Player</th>
              {th("rating", "Rating")}{th("minutes", "Min", "Minutes played")}{th("goals", "G", "Goals")}{th("assists", "A", "Assists")}
              {COLS.map((c) => th(c, SHORT[c], PLAYER_STAT_LABELS[c]))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.side + p.name}>
                <td className="left">
                  <button className="player-cell" onClick={() => onPick(p)}>
                    <span className={`team-tag ${p.side}`} aria-label={m[p.side].name} />
                    <Pos p={p.position} />{p.name}
                  </button>
                </td>
                <td><RatingBadge value={p.rating} size="sm" /></td>
                <td>{p.minutes}</td>
                <td>{p.goals || "–"}</td>
                <td>{p.assists || "–"}</td>
                {COLS.map((c) => <td key={c} className={p.estimated.includes(c) ? "est" : ""}>{p.stats[c]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ padding: ".75rem 1rem" }}>
        <i>Italic</i> numbers are estimated from team totals, because eFootball doesn't show them per player.
      </p>
    </>
  );
}

function PlayerSheet({ p, m, onClose }: { p: PlayerMatch; m: Match; onClose: () => void }) {
  const acc = pct(p.stats.accuratePasses, p.stats.passes);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={p.name} onClick={(e) => e.stopPropagation()}>
        <div className="panel-h">
          <div className="row">
            <Crest name={m[p.side].name} size={36} />
            <div>
              <h2 style={{ fontSize: "1.1rem" }}>{p.name}</h2>
              <span className="muted small">{p.position} · {m[p.side].name} · {p.minutes}' played</span>
            </div>
          </div>
          <div className="row">
            <RatingBadge value={p.rating} size="lg" />
            <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
          </div>
        </div>
        {p.gameRating ? <p className="muted small" style={{ padding: ".75rem 1rem 0" }}>In-game rating {p.gameRating.toFixed(1)} · eFScore rating {p.rating.toFixed(1)}</p> : null}
        <div className="kv">
          <div><b>{p.goals}</b><span>Goals</span></div>
          <div><b>{p.assists}</b><span>Assists</span></div>
          {COLS.map((c) => (
            <div key={c} className={p.estimated.includes(c) ? "est" : ""}>
              <b>{p.stats[c]}{c === "accuratePasses" ? ` (${acc}%)` : ""}</b>
              <span>{PLAYER_STAT_LABELS[c]}{p.estimated.includes(c) ? " · est." : ""}</span>
            </div>
          ))}
        </div>
        <div className="row" style={{ padding: "0 1rem 1rem" }}>
          <Link className="btn primary" to={`/player/${encodeURIComponent(p.name)}`}>Player profile<Icon name="chevron" size={16} /></Link>
        </div>
      </div>
    </div>
  );
}
