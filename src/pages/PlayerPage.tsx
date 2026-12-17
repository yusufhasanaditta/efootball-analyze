import { Link, useParams } from "react-router-dom";
import { GroupedBars, RadarChart } from "../components/charts";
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

const PROFILE = ["Scoring", "Creating", "Shooting", "Passing", "Defending", "Involvement"];

/** Per-90 profile, each axis scaled 0–1 against a strong-but-reachable ceiling. */
function profile(apps: App[]): number[] {
  const mins = Math.max(1, apps.reduce((s, a) => s + a.p.minutes, 0));
  const per90 = (f: (p: PlayerMatch) => number) => (apps.reduce((s, a) => s + f(a.p), 0) / mins) * 90;
  const passes = apps.reduce((s, a) => s + a.p.stats.passes, 0);
  const acc = passes ? apps.reduce((s, a) => s + a.p.stats.accuratePasses, 0) / passes : 0;
  const gk = apps[0].p.position === "GK";
  const c = (v: number) => Math.max(0, Math.min(1, v));
  return [
    c(per90((p) => p.goals) / 1),
    c(per90((p) => p.assists + p.stats.keyPasses) / 4),
    c(gk ? per90((p) => p.stats.saves) / 6 : per90((p) => p.stats.shotsOnTarget) / 3),
    c((acc - 0.6) / 0.35),
    c(per90((p) => p.stats.tackles + p.stats.interceptions) / 8),
    c(per90((p) => p.stats.passes) / 70),
  ];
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
  const season = profile(apps);
  const last = profile([apps[0]]);
  const axes = apps[0].p.position === "GK" ? PROFILE.map((a) => (a === "Shooting" ? "Saves" : a)) : PROFILE;
  const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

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
          <div className="grid-2">
            <section className="panel">
              <div className="panel-h"><h2>Player profile</h2><span className="muted small">Per 90 min</span></div>
              <div className="panel-b">
                <RadarChart axes={axes}
                  label={`Player profile per 90 minutes. ${axes.map((a, i) => `${a}: season ${Math.round(season[i] * 100)}, last match ${Math.round(last[i] * 100)}`).join("; ")}`}
                  series={[
                    { name: "Season", color: "var(--home)", values: season },
                    ...(apps.length > 1 ? [{ name: "Last match", color: "var(--away)", values: last, dashed: true }] : []),
                  ]} />
              </div>
            </section>
            <section className="panel">
              <div className="panel-h"><h2>Goal involvement</h2><span className="muted small">Last {recent.length}</span></div>
              <div className="panel-b">
                <GroupedBars labels={recent.map((a) => dayLabel(a.m.date))}
                  label={`Goals and assists per match, oldest first: ${recent.map((a) => `${a.p.goals} goals ${a.p.assists} assists`).join("; ")}`}
                  series={[
                    { name: "Goals", color: "var(--home)", values: recent.map((a) => a.p.goals) },
                    { name: "Assists", color: "var(--away)", values: recent.map((a) => a.p.assists) },
                  ]} />
              </div>
            </section>
          </div>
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
