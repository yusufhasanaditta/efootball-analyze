import { useState } from "react";
import { Link } from "react-router-dom";
import { BarList } from "../components/charts";
import { Icon } from "../components/icons";
import { CardTile, Crest, shortName } from "../components/ui";
import { bestStyle, fitsStyle, FORMATION_NAMES, isTeamPlaystyle, pickXI, suggestions, type Placed } from "../lib/dreamteam";
import { efhubLink, parseEfhubUrl } from "../lib/efhub";
import { ratingColor } from "../lib/rating";
import { actions, allManagers, allPlayers, useStore } from "../lib/store";
import {
  CARD_TYPES, DIVISIONS, PLAYER_PLAYSTYLES, POSITIONS, roleOf, TEAM_PLAYSTYLES,
  type Manager, type Match, type PlayerCard, type Role, type TeamPlaystyle,
} from "../lib/types";

const ROLES: { r: Role; label: string }[] = [
  { r: "GK", label: "Goalkeepers" }, { r: "DEF", label: "Defence" }, { r: "MID", label: "Midfield" }, { r: "ATT", label: "Attack" },
];

/** Shared datalists for the card editors (Squad and Database). */
export function CardDatalists() {
  return (
    <>
      <datalist id="playstyles">{PLAYER_PLAYSTYLES.map((p) => <option key={p} value={p} />)}</datalist>
      <datalist id="cardtypes">{CARD_TYPES.map((p) => <option key={p} value={p} />)}</datalist>
    </>
  );
}

/** Portrait pitch markings: own goal at the bottom. */
function PitchLinesV() {
  return (
    <svg className="dt-lines" viewBox="0 0 300 420" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
        <rect x="6" y="6" width="288" height="408" />
        <line x1="6" y1="210" x2="294" y2="210" />
        <circle cx="150" cy="210" r="38" />
        <rect x="80" y="6" width="140" height="62" />
        <rect x="80" y="352" width="140" height="62" />
        <rect x="118" y="6" width="64" height="22" />
        <rect x="118" y="392" width="64" height="22" />
      </g>
    </svg>
  );
}

/** The starting XI on turf, in the chosen formation. */
function DreamPitch({ xi, style }: { xi: Placed[]; style?: TeamPlaystyle }) {
  return (
    <div className="dt-pitch turf" role="img"
      aria-label={`Starting eleven: ${xi.map((p) => `${p.slot.pos} ${p.card?.name ?? "empty"}`).join(", ")}`}>
      <PitchLinesV />
      {xi.map((p, i) => {
        const fit = style && p.card?.playstyle ? fitsStyle(p.card, style) : null;
        return (
          <span key={i} className={`dt-slot${p.card ? "" : " empty"}${p.card && !p.natural ? " cover" : ""}`}
            style={{ left: `${p.slot.x * 100}%`, top: `${(1 - p.slot.y) * 100}%` }}>
            <span className="dt-chip">
              {p.card ? <b className="num">{p.card.overall || "–"}</b> : <Icon name="plus" size={14} />}
              <span>{p.slot.pos}</span>
              {fit !== null && <i className={fit ? "fit" : "nofit"} />}
            </span>
            {p.card && <span className="dt-name">{shortName(p.card.name)}</span>}
          </span>
        );
      })}
    </div>
  );
}

/** Manager card: playstyle proficiency, editable, with an efHub link. */
function ManagerCard({ manager, style }: { manager: Manager; style?: TeamPlaystyle }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(manager.proficiency ?? {});
  const [link, setLink] = useState(manager.efhubUrl ?? "");
  const linkOk = !link || !!parseEfhubUrl(link, "managers");
  const known = TEAM_PLAYSTYLES.filter((s) => typeof manager.proficiency?.[s] === "number");
  const open = () => { setDraft(manager.proficiency ?? {}); setLink(manager.efhubUrl ?? ""); setEdit(true); };

  return (
    <section className="panel">
      <div className="panel-h">
        <h3>Manager</h3>
        <div className="row">
          <a className="icon-btn sm" href={efhubLink(manager.name, manager.efhubUrl, "managers")} target="_blank" rel="noopener noreferrer"
            aria-label={`${manager.name} on efHub (opens in a new tab)`} title="efHub">
            <Icon name="external" size={16} />
          </a>
          <button className="icon-btn sm" aria-label={edit ? "Close editor" : `Edit ${manager.name}`} aria-expanded={edit}
            onClick={() => (edit ? setEdit(false) : open())}>
            <Icon name={edit ? "close" : "edit"} size={16} />
          </button>
        </div>
      </div>
      <div className="panel-b stack">
        <div className="mgr-head">
          <span className="mgr-mark" aria-hidden="true">{manager.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</span>
          <div>
            <b>{manager.name}</b>
            <p className="muted small">{[manager.formation, manager.booster && `Booster: ${manager.booster}`].filter(Boolean).join(" · ") || manager.playstyle}</p>
          </div>
        </div>
        {edit ? (
          <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            if (!linkOk) return;
            actions.saveManager({ ...manager, proficiency: draft, efhubUrl: link ? parseEfhubUrl(link, "managers")! : undefined });
            setEdit(false);
          }}>
            <p className="muted small">Copy the numbers from the manager card in eFootball (Game Plan, then Manager).</p>
            <div className="form-grid two">
              {TEAM_PLAYSTYLES.map((s) => (
                <label key={s} className="field">{s}
                  <input type="number" min={0} max={99} inputMode="numeric" value={draft[s] ?? ""}
                    onChange={(e) => setDraft({ ...draft, [s]: e.target.value === "" ? undefined : Math.min(99, Math.max(0, +e.target.value)) })} />
                </label>
              ))}
            </div>
            <label className="field">efHub manager link <span className="muted">(optional)</span>
              <input type="url" inputMode="url" placeholder="https://efhub.com/managers/…" value={link} onChange={(e) => setLink(e.target.value)}
                aria-invalid={!linkOk} aria-describedby={linkOk ? undefined : "mgr-link-err"} />
              {!linkOk && <span id="mgr-link-err" className="field-err">Paste a link that starts with https://efhub.com/managers/</span>}
            </label>
            <div><button className="btn primary" disabled={!linkOk}>Save manager</button></div>
          </form>
        ) : known.length ? (
          <BarList max={99} format={(v) => String(Math.round(v))}
            items={known.map((s) => ({
              key: s,
              label: s === style ? <b>{s}</b> : s,
              value: manager.proficiency![s]!,
              color: s === style ? "var(--accent)" : "color-mix(in srgb, var(--text) 28%, transparent)",
            }))} />
        ) : (
          <p className="muted small">No proficiency numbers yet. Tap edit to add them, or read the manager screen on Capture.</p>
        )}
      </div>
    </section>
  );
}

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
              key: l.r, label: l.label, value: l.avg, color: l === weakest ? "var(--away)" : "var(--home)",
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

/** Edit a card's Dream Team details: OVR, playstyle, level, card type, efHub link. */
export function CardEditor({ card, onClose }: { card: PlayerCard; onClose: () => void }) {
  const [d, setD] = useState({
    overall: String(card.overall || ""), playstyle: card.playstyle ?? "", level: String(card.level ?? ""),
    maxLevel: String(card.maxLevel ?? ""), cardType: card.cardType ?? "", efhubUrl: card.efhubUrl ?? "",
  });
  const linkOk = !d.efhubUrl || !!parseEfhubUrl(d.efhubUrl, "players");
  const num = (v: string) => { const n = Math.round(Number(v)); return v.trim() && n > 0 ? n : undefined; };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" role="dialog" aria-modal="true" aria-labelledby="ce-title" onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
        onSubmit={(e) => {
          e.preventDefault();
          if (!linkOk) return;
          actions.savePlayer({
            ...card, overall: num(d.overall) ?? card.overall, playstyle: d.playstyle.trim() || undefined,
            level: num(d.level), maxLevel: num(d.maxLevel), cardType: d.cardType.trim() || undefined,
            efhubUrl: d.efhubUrl ? parseEfhubUrl(d.efhubUrl, "players")! : undefined,
          });
          onClose();
        }}>
        <div className="panel-h">
          <h2 id="ce-title">{card.name}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="panel-b stack">
          <div className="form-grid two">
            <label className="field">Overall<input type="number" min={40} max={110} inputMode="numeric" value={d.overall} autoFocus onChange={(e) => setD({ ...d, overall: e.target.value })} /></label>
            <label className="field">Card type<input list="cardtypes" value={d.cardType} placeholder="Standard" onChange={(e) => setD({ ...d, cardType: e.target.value })} /></label>
            <label className="field">Level<input type="number" min={1} max={99} inputMode="numeric" value={d.level} onChange={(e) => setD({ ...d, level: e.target.value })} /></label>
            <label className="field">Max level<input type="number" min={1} max={99} inputMode="numeric" value={d.maxLevel} onChange={(e) => setD({ ...d, maxLevel: e.target.value })} /></label>
          </div>
          <label className="field">Playstyle
            <input list="playstyles" value={d.playstyle} placeholder="Goal Poacher" onChange={(e) => setD({ ...d, playstyle: e.target.value })} />
          </label>
          <label className="field">efHub card link <span className="muted">(optional)</span>
            <input type="url" inputMode="url" placeholder="https://efhub.com/players/…" value={d.efhubUrl}
              onChange={(e) => setD({ ...d, efhubUrl: e.target.value })} aria-invalid={!linkOk} aria-describedby={linkOk ? "ce-link-help" : "ce-link-err"} />
            {linkOk
              ? <span id="ce-link-help" className="muted small">Find the exact card on efHub, copy its address and paste it here.</span>
              : <span id="ce-link-err" className="field-err">Paste a link that starts with https://efhub.com/players/</span>}
          </label>
        </div>
        <div className="sticky-actions">
          <button className="btn primary" disabled={!linkOk}>Save card</button>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

/** Dream Team: formation XI, manager fit, suggestions, and every squad card. */
export default function Squad() {
  const s = useStore();
  const { profile, matches } = s;
  const [editing, setEditing] = useState<PlayerCard | null>(null);
  const order = (p: string) => POSITIONS.indexOf(p as (typeof POSITIONS)[number]);
  const cards = allPlayers(s).filter((c) => profile.squad.includes(c.id))
    .sort((a, b) => order(a.position) - order(b.position) || b.overall - a.overall);
  const managers = allManagers(s);
  const manager = managers.find((m) => m.id === profile.managerId);
  const known = (f?: string) => (f && FORMATION_NAMES.includes(f) ? f : undefined);
  const formation = known(profile.formation) ?? known(manager?.formation) ?? "4-3-3";
  const style: TeamPlaystyle | undefined = isTeamPlaystyle(profile.teamStyle)
    ? profile.teamStyle
    : manager ? bestStyle(manager)?.style : undefined;

  const avgFor = (name: string) => {
    const rs = matches.flatMap((m) => m.players.filter((p) => p.name === name && p.minutes > 0).map((p) => p.rating));
    return rs.length ? { avg: rs.reduce((a, b) => a + b, 0) / rs.length, n: rs.length } : null;
  };
  const formAvg = (n: string) => avgFor(n)?.avg ?? null;

  const xi = pickXI(cards, formation);
  const inXI = new Set(xi.flatMap((p) => (p.card ? [p.card.id] : [])));
  const bench = cards.filter((c) => !inXI.has(c.id));
  const tips = suggestions({ xi, bench, manager, style, formAvg });
  const starters = xi.flatMap((p) => (p.card ? [p.card] : []));
  const ratedXI = starters.filter((c) => c.overall > 0);
  const teamOvr = ratedXI.length ? ratedXI.reduce((a, c) => a + c.overall, 0) / ratedXI.length : 0;
  const styled = style ? starters.filter((c) => c.playstyle) : [];
  const fitPct = style && styled.length ? Math.round((styled.filter((c) => fitsStyle(c, style)).length / styled.length) * 100) : null;
  const setP = (patch: Partial<typeof profile>) => actions.setProfile({ ...profile, ...patch });

  return (
    <div className="page">
      <CardDatalists />
      <div className="page-head">
        <div className="row" style={{ gap: 16 }}>
          <Crest name={profile.teamName || "My Team"} size={56} />
          <div>
            <h1>{profile.teamName || "My Team"}</h1>
            <p className="muted small">
              {[profile.username && `@${profile.username}`, profile.division && `Division ${profile.division}`, manager?.name].filter(Boolean).join(" · ") || "Dream Team"}
            </p>
          </div>
        </div>
        <div className="row">
          <Link className="btn" to="/database"><Icon name="plus" size={18} />Add players</Link>
          <Link className="btn primary" to="/capture?mode=squad"><Icon name="capture" size={18} />Read squad screen</Link>
        </div>
      </div>

      <div className="two-col">
        <div className="stack">
          <section className="panel">
            <div className="panel-h">
              <h2>Starting XI</h2>
              <span className="muted small num">
                {teamOvr ? `${teamOvr.toFixed(1)} avg OVR` : ""}{fitPct !== null ? ` · ${fitPct}% suit ${style}` : ""}
              </span>
            </div>
            <div className="panel-b stack">
              <div className="dt-controls">
                <label className="field">Formation
                  <select value={formation} onChange={(e) => setP({ formation: e.target.value })}>
                    {FORMATION_NAMES.map((f) => <option key={f}>{f}</option>)}
                  </select>
                </label>
                <label className="field">Team playstyle
                  <select value={style ?? ""} onChange={(e) => setP({ teamStyle: e.target.value || undefined })}>
                    <option value="">Not set</option>
                    {TEAM_PLAYSTYLES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
                <label className="field">Manager
                  <select value={profile.managerId ?? ""} onChange={(e) => setP({ managerId: e.target.value || undefined })}>
                    <option value="">None</option>
                    {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </label>
              </div>
              {cards.length ? (
                <>
                  <DreamPitch xi={xi} style={style} />
                  {style && styled.length > 0 && (
                    <p className="dt-legend small muted">
                      <span><i className="fit" aria-hidden="true" />Playstyle suits {style}</span>
                      <span><i className="nofit" aria-hidden="true" />Less suited</span>
                      <span><i className="cover" aria-hidden="true" />Out of position</span>
                    </p>
                  )}
                </>
              ) : (
                <div className="empty">
                  <h3>No squad yet</h3>
                  <p className="muted">Read your squad from a screenshot of the Game Plan screen, or add players from the database.</p>
                  <div className="row" style={{ justifyContent: "center", marginTop: 12 }}>
                    <Link className="btn primary" to="/capture?mode=squad"><Icon name="capture" size={16} />Read squad screen</Link>
                    <Link className="btn" to="/database">Browse database</Link>
                  </div>
                </div>
              )}
            </div>
          </section>

          {tips.length > 0 && (
            <section className="panel">
              <div className="panel-h"><h2>Suggestions</h2></div>
              <ul className="hints">
                {tips.map((t, i) => <li key={i} className={`hint hint-${t.tone}`}>{t.text}</li>)}
              </ul>
            </section>
          )}
          {cards.length > 0 && (
            <section className="panel">
              <div className="panel-h">
                <h2>Squad</h2>
                <span className="muted small num">{cards.length} players · {bench.length} on the bench</span>
              </div>
              <div className="panel-b">
                <div className="pcard-grid">
                  {cards.map((c) => (
                    <CardTile key={c.id} card={c} form={formAvg(c.name)}>
                      <button className="icon-btn sm" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Icon name="edit" size={16} /></button>
                      <button className="icon-btn sm danger" aria-label={`Remove ${c.name} from squad`} onClick={() => actions.toggleSquad(c.id)}><Icon name="close" size={16} /></button>
                    </CardTile>
                  ))}
                </div>
              </div>
            </section>
          )}

          {cards.length > 0 && <SquadAnalysis cards={cards} matches={matches} avgFor={avgFor} />}
        </div>

        <aside className="stack">
          {manager ? <ManagerCard key={manager.id} manager={manager} style={style} /> : (
            <section className="panel">
              <div className="panel-h"><h3>Manager</h3></div>
              <div className="panel-b"><p className="muted small">Pick your manager to see their playstyle proficiency and how well your XI suits it.</p></div>
            </section>
          )}
          <section className="panel">
            <div className="panel-h"><h3>Account</h3></div>
            <div className="panel-b stack">
              <label className="field">eFootball username
                <input value={profile.username} autoComplete="off" onChange={(e) => setP({ username: e.target.value })} />
              </label>
              <label className="field">Team name
                <input value={profile.teamName} onChange={(e) => setP({ teamName: e.target.value })} />
              </label>
              <div className="form-grid two">
                <label className="field">Division
                  <select value={profile.division ?? ""} onChange={(e) => setP({ division: e.target.value ? +e.target.value : undefined })}>
                    <option value="">Not set</option>
                    {DIVISIONS.map((d) => <option key={d} value={d}>Division {d}</option>)}
                  </select>
                </label>
                <label className="field">Points
                  <input type="number" min={0} inputMode="numeric" value={profile.divisionPoints ?? ""}
                    onChange={(e) => setP({ divisionPoints: e.target.value === "" ? undefined : Math.max(0, Math.round(+e.target.value)) })} />
                </label>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {editing && <CardEditor card={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
