import { useState } from "react";
import { Link } from "react-router-dom";
import { GroupedBars, HeatPitch, LineChart, ResultSplit, ThirdsBar } from "../components/charts";
import { AutoCaptureCard } from "../components/AutoCapture";
import { Icon } from "../components/icons";
import { Crest, Empty, Pos, RatingBadge, ScoreBug, TurfLines, fmtDay, fmtTime } from "../components/ui";
import { demoMatch } from "../data/demo";
import { actions, useStore } from "../lib/store";
import { HEAT_COLS, HEAT_ROWS, type Match, type MatchMode, type Position } from "../lib/types";

function userAvg(m: Match) {
  const mine = m.players.filter((p) => p.side === m.userSide && p.minutes > 0);
  return mine.length ? mine.reduce((s, p) => s + p.rating, 0) / mine.length : 0;
}

export function result(m: Match): "W" | "D" | "L" {
  const own = m[m.userSide].score;
  const opp = m[m.userSide === "home" ? "away" : "home"].score;
  return own > opp ? "W" : own < opp ? "L" : "D";
}

const RESULT_WORD = { W: "Win", D: "Draw", L: "Loss" };
const MODE_SHORT: Record<MatchMode, string> = { Division: "Div", Event: "Event", Friendly: "Friendly", "Co-op": "Co-op", Tour: "Tour", Other: "FT" };

/** eFootball League standing: division, points and this season's division results. */
function DivisionCard({ division, points, matches }: { division?: number; points?: number; matches: Match[] }) {
  const div = matches.filter((m) => m.mode === "Division");
  if (!division && !div.length) return null;
  const w = div.filter((m) => result(m) === "W").length;
  const d = div.filter((m) => result(m) === "D").length;
  return (
    <section className="panel division">
      <div className="panel-h"><h3>eFootball League</h3><Link className="muted small" to="/squad">Edit</Link></div>
      <div className="panel-b division-b">
        <span className="division-badge" aria-label={division ? `Division ${division}` : "Division not set"}>
          <Icon name="trophy" size={18} /><b className="num">{division ?? "–"}</b>
        </span>
        <div>
          <b>{division ? `Division ${division}` : "Division not set"}</b>
          <p className="muted small">
            {points !== undefined ? `${points} pts · ` : ""}{div.length ? `${w}W ${d}D ${div.length - w - d}L in tracked division games` : "No division games tracked yet"}
          </p>
        </div>
      </div>
    </section>
  );
}

/** Season averages for the user's own players, best first. */
function topPlayers(matches: Match[]) {
  const agg = new Map<string, { name: string; position: Position; sum: number; n: number; goals: number }>();
  for (const m of matches)
    for (const p of m.players)
      if (p.side === m.userSide && p.minutes > 0) {
        const a = agg.get(p.name) ?? { name: p.name, position: p.position, sum: 0, n: 0, goals: 0 };
        a.sum += p.rating; a.n++; a.goals += p.goals;
        agg.set(p.name, a);
      }
  return [...agg.values()].map((a) => ({ ...a, avg: Math.round((a.sum / a.n) * 100) / 100 })).sort((a, b) => b.avg - a.avg).slice(0, 6);
}

type Trend = "goals" | "control" | "rating";
const TREND_LABEL: Record<Trend, string> = { goals: "Goals", control: "Control", rating: "Rating" };

/** Season trend charts, oldest match on the left. */
function Trends({ matches }: { matches: Match[] }) {
  const [view, setView] = useState<Trend>("goals");
  const list = matches.slice(0, 15).reverse();
  const opp = (m: Match) => (m.userSide === "home" ? "away" : "home");
  const labels = list.map((m) => new Date(m.date).toLocaleDateString(undefined, { day: "numeric", month: "short" }));
  const passAcc = (m: Match) => {
    const t = m.stats[m.userSide];
    return t.passes ? Math.round((t.successfulPasses / t.passes) * 100) : null;
  };
  return (
    <section className="panel">
      <div className="panel-h">
        <h2>Season trends</h2>
        <div className="seg sm" role="group" aria-label="Trend">
          {(Object.keys(TREND_LABEL) as Trend[]).map((k) => (
            <button key={k} className={view === k ? "active" : ""} aria-pressed={view === k} onClick={() => setView(k)}>{TREND_LABEL[k]}</button>
          ))}
        </div>
      </div>
      <div className="panel-b">
        {view === "goals" && (
          <GroupedBars labels={labels}
            label={`Goals scored and conceded per match, oldest first: ${list.map((m) => `${m[m.userSide].score}-${m[opp(m)].score}`).join(", ")}`}
            series={[
              { name: "Scored", color: "var(--home)", values: list.map((m) => m[m.userSide].score) },
              { name: "Conceded", color: "var(--away)", values: list.map((m) => m[opp(m)].score) },
            ]} />
        )}
        {view === "control" && (
          <LineChart labels={labels} min={0} max={100} suffix="%" ticks={[0, 25, 50, 75, 100]}
            label="Possession and pass accuracy per match"
            series={[
              { name: "Possession", color: "var(--home)", values: list.map((m) => m.stats[m.userSide].possession) },
              { name: "Pass accuracy", color: "var(--away)", values: list.map(passAcc) },
            ]} />
        )}
        {view === "rating" && (
          <LineChart labels={labels} min={4} max={10} ticks={[4, 6, 8, 10]}
            label="Average team rating per match"
            series={[{ name: "Team rating", color: "var(--home)", values: list.map((m) => +userAvg(m).toFixed(2)) }]} />
        )}
      </div>
    </section>
  );
}

/** Heat summed over every match that has radar data. */
function SeasonHeat({ matches }: { matches: Match[] }) {
  const withMv = matches.filter((m) => m.movement);
  if (!withMv.length) return null;
  const cells = new Array<number>(HEAT_COLS * HEAT_ROWS).fill(0);
  const thirds: [number, number, number] = [0, 0, 0];
  for (const m of withMv) {
    m.movement!.heat.user.forEach((v, i) => (cells[i] += v));
    m.movement!.thirds.forEach((v, i) => (thirds[i] += v / withMv.length));
  }
  return (
    <section className="panel">
      <div className="panel-h"><h3>Season heatmap</h3><span className="muted small">{withMv.length} recorded</span></div>
      <div className="panel-b stack">
        <HeatPitch cells={cells} color="var(--home)" label={`Your team's positions across ${withMv.length} recorded matches`} />
        <ThirdsBar thirds={thirds} color="var(--home)" />
      </div>
    </section>
  );
}

export default function Home() {
  const { matches, profile } = useStore();
  const form = matches.slice(0, 5).map(result);
  const wins = matches.filter((m) => result(m) === "W").length;
  const goals = matches.reduce((s, m) => s + m[m.userSide].score, 0);
  const conceded = matches.reduce((s, m) => s + m[m.userSide === "home" ? "away" : "home"].score, 0);
  const avg = matches.length ? matches.reduce((s, m) => s + userAvg(m), 0) / matches.length : 0;

  const days = new Map<string, Match[]>();
  for (const m of matches) {
    const k = fmtDay(m.date);
    days.set(k, [...(days.get(k) ?? []), m]);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{profile.teamName || "My Team"}</h1>
          <p className="muted">{profile.username ? `@${profile.username} · ` : ""}{matches.length} {matches.length === 1 ? "match" : "matches"} tracked</p>
        </div>
        <div className="row">
          <Link className="btn" to="/match/new"><Icon name="plus" size={18} />Manual entry</Link>
          <Link className="btn primary" to="/capture"><Icon name="capture" size={18} />Capture match</Link>
        </div>
      </div>

      <AutoCaptureCard />

      {matches.length === 0 ? (
        <Empty title="No matches yet">
          <p className="muted">Play a match in eFootball, then capture the post-match stats screen. Or load a demo to see how it looks.</p>
          <div className="row" style={{ justifyContent: "center", marginTop: ".75rem" }}>
            <button className="btn primary" onClick={() => actions.saveMatch(demoMatch())}>Load demo match</button>
            <Link className="btn" to="/capture">Capture a match</Link>
          </div>
        </Empty>
      ) : (
        <div className="two-col">
          <div className="stack">
            <LastMatch m={matches[0]} />
            <section className="panel kpis" aria-label="Season summary">
              <div className="kpi"><b>{wins}/{matches.length}</b><span>Wins</span></div>
              <div className="kpi"><b>{goals}</b><span>Goals for</span></div>
              <div className="kpi"><b>{conceded}</b><span>Goals against</span></div>
              <div className="kpi"><b>{avg ? avg.toFixed(2) : "–"}</b><span>Avg rating</span></div>
            </section>

            <Trends matches={matches} />

            <section className="panel">
              <div className="panel-h"><h2>Matches</h2></div>
              {[...days.entries()].map(([day, list]) => (
                <div key={day}>
                  <div className="day-h">{day}</div>
                  {list.map((m) => <MatchRow key={m.id} m={m} />)}
                </div>
              ))}
            </section>
          </div>

          <aside className="stack">
            <DivisionCard division={profile.division} points={profile.divisionPoints} matches={matches} />
            <section className="panel">
              <div className="panel-h"><h3>Form</h3><span className="muted small">Last {form.length}</span></div>
              <div className="panel-b">
                <div className="form">
                  {form.map((r, i) => <span key={i} className={`form-${r}`} title={RESULT_WORD[r]}>{r}</span>)}
                </div>
                <div className="mt">
                  <ResultSplit w={wins} d={matches.filter((m) => result(m) === "D").length} l={matches.filter((m) => result(m) === "L").length} />
                </div>
              </div>
            </section>
            <SeasonHeat matches={matches} />
            <section className="panel">
              <div className="panel-h"><h3>Top rated players</h3><span className="muted small">Avg</span></div>
              <ul className="mini">
                {topPlayers(matches).map((p) => (
                  <li key={p.name}>
                    <Link className="mini-row" to={`/player/${encodeURIComponent(p.name)}`}>
                      <Pos p={p.position} />
                      <span className="grow"><b>{p.name}</b><small>{p.n} {p.n === 1 ? "match" : "matches"} · {p.goals} {p.goals === 1 ? "goal" : "goals"}</small></span>
                      <RatingBadge value={p.avg} size="sm" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

/** The latest result, drawn as a floodlit scoreboard on turf. */
function LastMatch({ m }: { m: Match }) {
  const r = result(m);
  const avg = userAvg(m);
  return (
    <Link to={`/match/${m.id}`} className="turf hero-match"
      aria-label={`Last match: ${m.home.name} ${m.home.score} - ${m.away.score} ${m.away.name}, ${RESULT_WORD[r]}. Open match`}>
      <TurfLines />
      <span className="hero-meta"><span>Last match</span><span>{[m.mode && m.mode !== "Other" ? m.mode : "", m.competition, fmtDay(m.date)].filter(Boolean).join(" · ")}</span></span>
      <span className="hero-score">
        <span className="hero-team"><Crest name={m.home.name} size={44} /><span>{m.home.name}</span></span>
        <ScoreBug home={m.home.score} away={m.away.score} size="lg" />
        <span className="hero-team"><Crest name={m.away.name} size={44} /><span>{m.away.name}</span></span>
      </span>
      <span className="hero-foot">
        <span className={`res res-${r}`}>{RESULT_WORD[r]}</span>
        {avg > 0 && <span>Team rating <b className="num">{avg.toFixed(2)}</b></span>}
        <span className="hero-open">Open match<Icon name="chevron" size={16} /></span>
      </span>
    </Link>
  );
}

function MatchRow({ m }: { m: Match }) {
  const r = result(m);
  const homeWin = m.home.score > m.away.score;
  const awayWin = m.away.score > m.home.score;
  return (
    <Link to={`/match/${m.id}`} className="mrow" aria-label={`${m.home.name} ${m.home.score} - ${m.away.score} ${m.away.name}, ${RESULT_WORD[r]}`}>
      <span className="mrow-time"><b>{fmtTime(m.date)}</b>{m.mode && m.mode !== "Other" ? MODE_SHORT[m.mode] : "FT"}</span>
      <span className="mrow-teams">
        <span className={`team-line ${homeWin ? "win" : ""}`}><Crest name={m.home.name} size={20} /><span>{m.home.name}</span></span>
        <span className={`team-line ${awayWin ? "win" : ""}`}><Crest name={m.away.name} size={20} /><span>{m.away.name}</span></span>
      </span>
      <span className="mrow-score">
        <span className={awayWin ? "lose" : ""}>{m.home.score}</span>
        <span className={homeWin ? "lose" : ""}>{m.away.score}</span>
      </span>
      <span className="mrow-end">
        <span className="form"><span className={`form-${r}`}>{r}</span></span>
        <RatingBadge value={Math.round(userAvg(m) * 10) / 10} size="sm" />
      </span>
    </Link>
  );
}
