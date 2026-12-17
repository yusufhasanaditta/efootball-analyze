import { Link } from "react-router-dom";
import { RatingBadge } from "../components/ui";
import { actions, allManagers, allPlayers, useStore } from "../lib/store";

/** The user's eFootball account: name, team, manager, squad + per-player averages. */
export default function Squad() {
  const s = useStore();
  const { profile, matches } = s;
  const cards = allPlayers(s).filter((c) => profile.squad.includes(c.id));
  const managers = allManagers(s);

  const avgFor = (name: string) => {
    const rs = matches.flatMap((m) => m.players.filter((p) => p.name === name && p.minutes > 0).map((p) => p.rating));
    return rs.length ? { avg: rs.reduce((a, b) => a + b, 0) / rs.length, n: rs.length } : null;
  };

  return (
    <div className="page">
      <h1>My eFootball account</h1>
      <section className="card form-grid">
        <label>Username<input value={profile.username} onChange={(e) => actions.setProfile({ ...profile, username: e.target.value })} /></label>
        <label>Team name<input value={profile.teamName} onChange={(e) => actions.setProfile({ ...profile, teamName: e.target.value })} /></label>
        <label>Manager
          <select value={profile.managerId ?? ""} onChange={(e) => actions.setProfile({ ...profile, managerId: e.target.value || undefined })}>
            <option value="">—</option>
            {managers.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.playstyle})</option>)}
          </select>
        </label>
      </section>

      <div className="row-between">
        <h2>Squad ({cards.length})</h2>
        <div className="row">
          <Link className="btn" to="/database">+ From database</Link>
          <Link className="btn primary" to="/capture">◉ Read squad from screen</Link>
        </div>
      </div>

      <section className="card">
        {cards.length === 0 ? (
          <p className="muted">No players yet. Read your squad from a screenshot, or add players from the database.</p>
        ) : (
          <ul className="plist">
            {cards.map((c) => {
              const a = avgFor(c.name);
              return (
                <li key={c.id}>
                  <span className="pos">{c.position}</span>
                  <Link to={`/player/${encodeURIComponent(c.name)}`}>{c.name}</Link>
                  <small className="muted">{c.overall || "–"} {c.cardType ?? ""}</small>
                  {a ? <RatingBadge value={Math.round(a.avg * 10) / 10} size="sm" /> : <small className="muted">no games</small>}
                  <button className="icon-btn" aria-label={`Remove ${c.name}`} onClick={() => actions.toggleSquad(c.id)}>×</button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
