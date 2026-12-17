import { Link, useParams } from "react-router-dom";
import { Empty, RatingBadge, fmtDate } from "../components/ui";
import { useStore } from "../lib/store";
import { PLAYER_STAT_LABELS, type PlayerStats } from "../lib/types";

/** Season profile for one player across every tracked match. */
export default function PlayerPage() {
  const name = decodeURIComponent(useParams().name ?? "");
  const { matches } = useStore();
  const apps = matches.flatMap((m) =>
    m.players.filter((p) => p.name === name && p.minutes > 0).map((p) => ({ m, p })),
  );
  if (apps.length === 0) return <Empty title={`No matches for ${name}`}><Link to="/" className="btn">Back</Link></Empty>;

  const sum = (f: (x: (typeof apps)[number]) => number) => apps.reduce((s, x) => s + f(x), 0);
  const avg = sum((x) => x.p.rating) / apps.length;
  const keys = Object.keys(PLAYER_STAT_LABELS) as (keyof PlayerStats)[];
  const last = apps.slice(0, 10).reverse();

  return (
    <div className="page">
      <section className="card hero">
        <div>
          <h1>{name}</h1>
          <p className="muted">{apps[0].p.position} · {apps.length} matches · {sum((x) => x.p.minutes)}'</p>
        </div>
        <RatingBadge value={Math.round(avg * 100) / 100} size="lg" />
      </section>

      <section className="card">
        <h3>Rating form</h3>
        <div className="spark" role="img" aria-label="Ratings in last matches">
          {last.map(({ m, p }) => (
            <Link key={m.id} to={`/match/${m.id}`} className="spark-col" title={`${m.home.name} ${m.home.score}-${m.away.score} ${m.away.name}`}>
              <div style={{ height: `${((p.rating - 3) / 7) * 100}%` }}><RatingBadge value={p.rating} size="sm" /></div>
            </Link>
          ))}
        </div>
      </section>

      <section className="card sheet-grid">
        <div><b>{sum((x) => x.p.goals)}</b><span>Goals</span></div>
        <div><b>{sum((x) => x.p.assists)}</b><span>Assists</span></div>
        {keys.map((k) => (
          <div key={k}><b>{sum((x) => x.p.stats[k])}</b><span>{PLAYER_STAT_LABELS[k]}</span></div>
        ))}
      </section>

      <section className="card">
        <h3>Matches</h3>
        <ul className="plist">
          {apps.map(({ m, p }) => (
            <li key={m.id}>
              <Link to={`/match/${m.id}`}>
                <small className="muted">{fmtDate(m.date)}</small>
                {m.home.name} {m.home.score}-{m.away.score} {m.away.name}
                <small className="muted">{p.goals ? `⚽${p.goals} ` : ""}{p.assists ? `🅰${p.assists}` : ""}</small>
                <RatingBadge value={p.rating} size="sm" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
