import { Link } from "react-router-dom";
import { BarList } from "../components/charts";
import { Icon } from "../components/icons";
import { Crest, Pos, RatingBadge } from "../components/ui";
import { actions, allManagers, allPlayers, useStore } from "../lib/store";
import { ratingColor } from "../lib/rating";
import { POSITIONS, roleOf, type Match, type PlayerCard, type Role } from "../lib/types";

const ROLES: { r: Role; label: string }[] = [
  { r: "GK", label: "Goalkeepers" }, { r: "DEF", label: "Defence" }, { r: "MID", label: "Midfield" }, { r: "ATT", label: "Attack" },
];

/** Squad strength by line, depth, and who is in form. */
function SquadAnalysis({ cards, matches, avgFor }: {
  cards: PlayerCard[]; matches: Match[]; avgFor: (n: string) => { avg: number; n: number } | null;
}) {
  const rated = cards.filter((c) => c.overall > 0);
  const lines = ROLES.map(({ r, label }) => {
    const list = rated.filter((c) => roleOf(c.position) === r);
    const all = cards.filter((c) => roleOf(c.position) === r);
    return { r, label, n: all.length, avg: list.length ? list.reduce((s, c) => s + c.overall, 0) / list.length : 0 };
  });
  const filled = lines.filter((l) => l.avg > 0);
  const weakest = filled.length > 1 ? [...filled].sort((a, b) => a.avg - b.avg)[0] : null;
  const form = cards
    .map((c) => ({ c, a: avgFor(c.name) }))
    .filter((x): x is { c: PlayerCard; a: { avg: number; n: number } } => !!x.a)
    .sort((a, b) => b.a.avg - a.a.avg)
    .slice(0, 6);
  const unused = cards.filter((c) => !avgFor(c.name)).length;
  const avgOvr = rated.length ? rated.reduce((s, c) => s + c.overall, 0) / rated.length : 0;
  const minNeed: Record<Role, number> = { GK: 2, DEF: 6, MID: 6, ATT: 4 };
  const thin = lines.filter((l) => l.n < minNeed[l.r]);

  return (
    <section className="panel">
      <div className="panel-h"><h2>Squad analysis</h2></div>
      <div className="kpis">
        <div className="kpi"><b>{avgOvr ? avgOvr.toFixed(1) : "–"}</b><span>Avg OVR</span></div>
        <div className="kpi"><b>{rated.length ? Math.max(...rated.map((c) => c.overall)) : "–"}</b><span>Best OVR</span></div>
        <div className="kpi"><b>{cards.length}</b><span>Players</span></div>
        <div className="kpi"><b>{matches.length ? cards.length - unused : "–"}</b><span>Used in matches</span></div>
      </div>
      <div className="panel-b grid-2">
        <div>
          <h3 className="mb">Strength by line <span className="muted small">avg OVR</span></h3>
          <BarList max={100} format={(v) => (v ? v.toFixed(1) : "–")}
            items={lines.map((l) => ({
              key: l.r, label: l.label, value: l.avg, color: "var(--home)",
              aside: <span className="muted small bl-aside">{l.n}</span>,
            }))} />
          <ul className="insights">
            {weakest && <li>Weakest line: <b>{weakest.label}</b> ({weakest.avg.toFixed(1)}). Upgrade it first.</li>}
            {thin.map((l) => <li key={l.r}>Thin cover in <b>{l.label.toLowerCase()}</b>: {l.n} of {minNeed[l.r]} recommended.</li>)}
            {!weakest && thin.length === 0 && <li>Balanced squad. Add OVR values for a deeper read.</li>}
          </ul>
        </div>
        <div>
          <h3 className="mb">In form <span className="muted small">avg match rating</span></h3>
          {form.length ? (
            <BarList max={10} format={(v) => v.toFixed(1)}
              items={form.map(({ c, a }) => ({
                key: c.id,
                label: <Link to={`/player/${encodeURIComponent(c.name)}`}>{c.name}</Link>,
                value: a.avg,
                color: ratingColor(a.avg),
                aside: <span className="muted small bl-aside">{a.n}</span>,
              }))} />
          ) : (
            <p className="muted small">Play and capture a match to see who is in form.</p>
          )}
        </div>
      </div>
    </section>
  );
}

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

      {cards.length > 0 && <SquadAnalysis cards={cards} matches={matches} avgFor={avgFor} />}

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
