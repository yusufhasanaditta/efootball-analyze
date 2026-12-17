import { Link } from "react-router-dom";
import { Icon } from "../components/icons";
import { Crest, Empty, Pos, RatingBadge, fmtDay, fmtTime } from "../components/ui";
import { demoMatch } from "../data/demo";
import { actions, useStore } from "../lib/store";
import type { Match, Position } from "../lib/types";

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
            <section className="panel kpis" aria-label="Season summary">
              <div className="kpi"><b>{wins}/{matches.length}</b><span>Wins</span></div>
              <div className="kpi"><b>{goals}</b><span>Goals for</span></div>
              <div className="kpi"><b>{conceded}</b><span>Goals against</span></div>
              <div className="kpi"><b>{avg ? avg.toFixed(2) : "–"}</b><span>Avg rating</span></div>
            </section>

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
            <section className="panel">
              <div className="panel-h"><h3>Form</h3><span className="muted small">Last {form.length}</span></div>
              <div className="panel-b">
                <div className="form">
                  {form.map((r, i) => <span key={i} className={`form-${r}`} title={RESULT_WORD[r]}>{r}</span>)}
                </div>
              </div>
            </section>
            <section className="panel">
              <div className="panel-h"><h3>Top rated players</h3><span className="muted small">Avg</span></div>
              <ul className="mini">
                {topPlayers(matches).map((p) => (
                  <li key={p.name}>
                    <Link className="mini-row" to={`/player/${encodeURIComponent(p.name)}`}>
                      <Pos p={p.position} />
                      <span className="grow"><b>{p.name}</b><small>{p.n} {p.n === 1 ? "match" : "matches"} · {p.goals} goals</small></span>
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

function MatchRow({ m }: { m: Match }) {
  const r = result(m);
  const homeWin = m.home.score > m.away.score;
  const awayWin = m.away.score > m.home.score;
  return (
    <Link to={`/match/${m.id}`} className="mrow" aria-label={`${m.home.name} ${m.home.score} - ${m.away.score} ${m.away.name}, ${RESULT_WORD[r]}`}>
      <span className="mrow-time"><b>{fmtTime(m.date)}</b>FT</span>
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
