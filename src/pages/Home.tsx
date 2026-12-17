import { Link } from "react-router-dom";
import { Empty, RatingBadge, fmtDate } from "../components/ui";
import { demoMatch } from "../data/demo";
import { actions, useStore } from "../lib/store";
import type { Match } from "../lib/types";

function userAvg(m: Match) {
  const mine = m.players.filter((p) => p.side === m.userSide && p.minutes > 0);
  return mine.length ? mine.reduce((s, p) => s + p.rating, 0) / mine.length : 0;
}

export function result(m: Match): "W" | "D" | "L" {
  const own = m[m.userSide].score;
  const opp = m[m.userSide === "home" ? "away" : "home"].score;
  return own > opp ? "W" : own < opp ? "L" : "D";
}

export default function Home() {
  const { matches, profile } = useStore();
  const form = matches.slice(0, 5).map(result);
  const wins = matches.filter((m) => result(m) === "W").length;
  const goals = matches.reduce((s, m) => s + m[m.userSide].score, 0);

  return (
    <div className="page">
      <section className="hero card">
        <div>
          <h1>{profile.teamName || "My Team"}</h1>
          <p className="muted">{profile.username ? `@${profile.username} · ` : ""}{matches.length} matches tracked</p>
        </div>
        <div className="hero-stats">
          <div><b>{wins}</b><span>Wins</span></div>
          <div><b>{goals}</b><span>Goals</span></div>
          <div className="form">{form.map((r, i) => <span key={i} className={`form-${r}`}>{r}</span>)}</div>
        </div>
      </section>

      <div className="row-between">
        <h2>Matches</h2>
        <div className="row">
          <Link className="btn" to="/match/new">+ Manual</Link>
          <Link className="btn primary" to="/capture">◉ Capture match</Link>
        </div>
      </div>

      {matches.length === 0 ? (
        <Empty title="No matches yet">
          <p className="muted">Play a match in eFootball, then capture the post-match stats screen. Or load a demo to see how it looks.</p>
          <button className="btn primary" onClick={() => actions.saveMatch(demoMatch())}>Load demo match</button>
        </Empty>
      ) : (
        <ul className="match-list card">
          {matches.map((m) => {
            const r = result(m);
            return (
              <li key={m.id}>
                <Link to={`/match/${m.id}`} className="match-row">
                  <span className="match-date">{fmtDate(m.date)}<small>{m.competition}</small></span>
                  <span className="match-teams">
                    <span className={m.userSide === "home" ? "me" : ""}>{m.home.name}</span>
                    <span className={m.userSide === "away" ? "me" : ""}>{m.away.name}</span>
                  </span>
                  <span className="match-score"><b>{m.home.score}</b><b>{m.away.score}</b></span>
                  <span className={`pill form-${r}`}>{r}</span>
                  <RatingBadge value={Math.round(userAvg(m) * 10) / 10} size="sm" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
