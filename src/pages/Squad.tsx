import { Link } from "react-router-dom";
import { Icon } from "../components/icons";
import { Crest, Pos, RatingBadge } from "../components/ui";
import { actions, allManagers, allPlayers, useStore } from "../lib/store";
import { POSITIONS } from "../lib/types";

/** The user's eFootball account: name, team, manager, squad + per-player averages. */
export default function Squad() {
  const s = useStore();
  const { profile, matches } = s;
  const order = (p: string) => POSITIONS.indexOf(p as (typeof POSITIONS)[number]);
  const cards = allPlayers(s).filter((c) => profile.squad.includes(c.id)).sort((a, b) => order(a.position) - order(b.position));
  const managers = allManagers(s);
  const manager = managers.find((m) => m.id === profile.managerId);

  const avgFor = (name: string) => {
    const rs = matches.flatMap((m) => m.players.filter((p) => p.name === name && p.minutes > 0).map((p) => p.rating));
    return rs.length ? { avg: rs.reduce((a, b) => a + b, 0) / rs.length, n: rs.length } : null;
  };

  return (
    <div className="page">
      <section className="panel">
        <div className="profile-head">
          <Crest name={profile.teamName || "My Team"} size={64} />
          <div>
            <h1>{profile.teamName || "My Team"}</h1>
            <p className="muted small">{profile.username ? `@${profile.username}` : "eFootball account"}{manager ? ` · ${manager.name} (${manager.playstyle})` : ""}</p>
          </div>
        </div>
        <div className="panel-b form-grid" style={{ borderTop: "1px solid var(--line)" }}>
          <label className="field">Username
            <input value={profile.username} autoComplete="off" onChange={(e) => actions.setProfile({ ...profile, username: e.target.value })} />
          </label>
          <label className="field">Team name
            <input value={profile.teamName} onChange={(e) => actions.setProfile({ ...profile, teamName: e.target.value })} />
          </label>
          <label className="field">Manager
            <select value={profile.managerId ?? ""} onChange={(e) => actions.setProfile({ ...profile, managerId: e.target.value || undefined })}>
              <option value="">None</option>
              {managers.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.playstyle})</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="panel">
        <div className="panel-h">
          <h2>Squad <span className="chip">{cards.length}</span></h2>
          <div className="row">
            <Link className="btn sm" to="/database"><Icon name="plus" size={16} />From database</Link>
            <Link className="btn sm primary" to="/capture"><Icon name="capture" size={16} />Read from screen</Link>
          </div>
        </div>
        {cards.length === 0 ? (
          <div className="empty muted">No players yet. Read your squad from a screenshot, or add players from the database.</div>
        ) : (
          <ul className="mini">
            {cards.map((c) => {
              const a = avgFor(c.name);
              return (
                <li key={c.id} className="mini-row">
                  <Pos p={c.position} />
                  <Link className="grow" to={`/player/${encodeURIComponent(c.name)}`}>
                    <b>{c.name}</b>
                    <small>{[c.overall ? `${c.overall} OVR` : "", c.cardType, c.club].filter(Boolean).join(" · ")}{a ? ` · ${a.n} ${a.n === 1 ? "match" : "matches"}` : ""}</small>
                  </Link>
                  {a ? <RatingBadge value={Math.round(a.avg * 10) / 10} size="sm" /> : <RatingBadge value={0} size="sm" />}
                  <button className="icon-btn danger" aria-label={`Remove ${c.name} from squad`} onClick={() => actions.toggleSquad(c.id)}>
                    <Icon name="close" size={18} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
