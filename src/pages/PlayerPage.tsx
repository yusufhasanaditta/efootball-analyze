import { Link, useParams } from "react-router-dom";
import { Icon } from "../components/icons";
import { Crest, Empty, Pos, RatingBadge, fmtDate, initials } from "../components/ui";
import { ratingColor } from "../lib/rating";
import { useStore } from "../lib/store";
import { PLAYER_STAT_LABELS, type Match, type PlayerMatch, type PlayerStats } from "../lib/types";

type App = { m: Match; p: PlayerMatch };

/** Rating per match, oldest left. Y axis fixed 3–10 so charts compare across players. */
function RatingChart({ apps }: { apps: App[] }) {
  const W = 640, H = 200, L = 30, R = 14, T = 14, B = 26;
  const pts = apps.map((a, i) => ({
    x: L + (apps.length === 1 ? (W - L - R) / 2 : (i / (apps.length - 1)) * (W - L - R)),
    y: T + ((10 - a.p.rating) / 7) * (H - T - B),
    a,
  }));
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");
  const area = `${line}L${pts[pts.length - 1].x},${H - B}L${pts[0].x},${H - B}Z`;
  const ticks = [4, 6, 8, 10];
  const summary = apps.map((a) => a.p.rating.toFixed(1)).join(", ");
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Ratings over the last ${apps.length} matches, oldest first: ${summary}`}>
      {ticks.map((t) => {
        const y = T + ((10 - t) / 7) * (H - T - B);
        return (
          <g key={t}>
            <line className="grid" x1={L} x2={W - R} y1={y} y2={y} />
            <text x={L - 8} y={y + 4} textAnchor="end">{t}</text>
          </g>
        );
      })}
      {pts.length > 1 && <path className="area" d={area} />}
      {pts.length > 1 && <path className="line" d={line} />}
      {pts.map((p) => (
        <Link key={p.a.m.id} to={`/match/${p.a.m.id}`} aria-label={`${p.a.m.home.name} ${p.a.m.home.score}-${p.a.m.away.score} ${p.a.m.away.name}: ${p.a.p.rating.toFixed(1)}`}>
          <circle cx={p.x} cy={p.y} r={14} fill="transparent" />
          <circle cx={p.x} cy={p.y} r={5} fill={ratingColor(p.a.p.rating)} stroke="var(--surface)" strokeWidth={2} />
          <title>{`${fmtDate(p.a.m.date)} · ${p.a.p.rating.toFixed(1)}`}</title>
        </Link>
      ))}
      {pts.length > 0 && (
        <>
          <text x={pts[0].x} y={H - 6} textAnchor="start">{new Date(pts[0].a.m.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</text>
          {pts.length > 1 && <text x={pts[pts.length - 1].x} y={H - 6} textAnchor="end">{new Date(pts[pts.length - 1].a.m.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</text>}
        </>
      )}
    </svg>
  );
}

/** Season profile for one player across every tracked match. */
export default function PlayerPage() {
  const name = decodeURIComponent(useParams().name ?? "");
  const { matches } = useStore();
  const apps: App[] = matches.flatMap((m) =>
    m.players.filter((p) => p.name === name && p.minutes > 0).map((p) => ({ m, p })),
  );
  if (apps.length === 0) return <Empty title={`No matches for ${name}`}><Link to="/" className="btn">Back to matches</Link></Empty>;

  const sum = (f: (x: App) => number) => apps.reduce((s, x) => s + f(x), 0);
  const avg = sum((x) => x.p.rating) / apps.length;
  const keys = Object.keys(PLAYER_STAT_LABELS) as (keyof PlayerStats)[];
  const best = Math.max(...apps.map((x) => x.p.rating));
  const recent = apps.slice(0, 12).reverse();

  return (
    <div className="page">
      <section className="panel">
        <div className="profile-head">
          <span className="avatar" aria-hidden="true">{initials(name)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1>{name}</h1>
            <div className="row muted small"><Pos p={apps[0].p.position} />{apps.length} {apps.length === 1 ? "match" : "matches"} · {sum((x) => x.p.minutes)} min</div>
          </div>
          <div style={{ textAlign: "center" }}>
            <RatingBadge value={Math.round(avg * 100) / 100} size="lg" />
            <div className="muted small">Avg rating</div>
          </div>
        </div>
        <div className="kpis">
          <div className="kpi"><b>{sum((x) => x.p.goals)}</b><span>Goals</span></div>
          <div className="kpi"><b>{sum((x) => x.p.assists)}</b><span>Assists</span></div>
          <div className="kpi"><b>{best.toFixed(1)}</b><span>Best rating</span></div>
          <div className="kpi"><b>{Math.round(sum((x) => x.p.minutes) / apps.length)}'</b><span>Min / match</span></div>
        </div>
      </section>

      <div className="two-col">
        <div className="stack">
          <section className="panel">
            <div className="panel-h"><h2>Rating form</h2><span className="muted small">Last {recent.length}</span></div>
            <div className="panel-b"><RatingChart apps={recent} /></div>
          </section>
          <section className="panel">
            <div className="panel-h"><h2>Matches</h2></div>
            <ul className="mini">
              {apps.map(({ m, p }) => (
                <li key={m.id}>
                  <Link className="mini-row" to={`/match/${m.id}`}>
                    <Crest name={m[m.userSide === "home" ? "away" : "home"].name} size={28} />
                    <span className="grow">
                      <b>{m.home.name} {m.home.score}-{m.away.score} {m.away.name}</b>
                      <small>{fmtDate(m.date)} · {p.minutes}'</small>
                    </span>
                    {p.goals > 0 && <span className="chip" aria-label={`${p.goals} goals`}><Icon name="ball" size={13} />{p.goals}</span>}
                    {p.assists > 0 && <span className="chip" aria-label={`${p.assists} assists`}><Icon name="assist" size={13} />{p.assists}</span>}
                    <RatingBadge value={p.rating} size="sm" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <aside className="panel">
          <div className="panel-h"><h3>Season totals</h3></div>
          <div className="kv">
            {keys.map((k) => (
              <div key={k}><b>{sum((x) => x.p.stats[k])}</b><span>{PLAYER_STAT_LABELS[k]}</span></div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
