import { useMemo, useState } from "react";
import { BarList } from "../components/charts";
import { Icon } from "../components/icons";
import { CardTile } from "../components/ui";
import { bestStyle } from "../lib/dreamteam";
import { efhubLink, efhubSearchUrl, parseEfhubUrl } from "../lib/efhub";
import { shareCard, useCloud } from "../lib/cloud";
import { actions, allManagers, allPlayers, uid, useStore } from "../lib/store";
import { POSITIONS, roleOf, TEAM_PLAYSTYLES, type Manager, type PlayerCard, type Position, type Role, type TeamPlaystyle } from "../lib/types";
import { CardDatalists, CardEditor } from "./Squad";

const PAGE = 36;
type Source = "all" | "seed" | "community" | "mine";
const SOURCES: { v: Source; label: string }[] = [
  { v: "all", label: "All" }, { v: "mine", label: "My cards" }, { v: "community", label: "Community" }, { v: "seed", label: "Starter set" },
];
const ROLES: { v: Role | ""; label: string }[] = [
  { v: "", label: "All" }, { v: "GK", label: "GK" }, { v: "DEF", label: "Defence" }, { v: "MID", label: "Midfield" }, { v: "ATT", label: "Attack" },
];
const sourceOf = (p: PlayerCard): Source => (p.custom ? "mine" : p.community ? "community" : "seed");

/** A row of toggle chips: one choice of many. */
function ChipGroup<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="chip-group" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v || "all"} type="button" className="fchip" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
      ))}
    </div>
  );
}

/** A manager card: best team playstyle, proficiency bars and efHub link. */
function ManagerTile({ m }: { m: Manager }) {
  const best = bestStyle(m);
  const known = TEAM_PLAYSTYLES.filter((s) => typeof m.proficiency?.[s] === "number");
  return (
    <article className="pcard mgr-tile">
      <div className="mgr-head">
        <span className="mgr-mark" aria-hidden="true">{m.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="pcard-name" style={{ display: "block", marginTop: 0 }}>{m.name}</b>
          <span className="pcard-meta">{[best?.style ?? m.playstyle, m.formation].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
      {known.length > 0 && (
        <BarList max={99} format={(v) => String(Math.round(v))}
          items={known.map((s) => ({
            key: s, label: s, value: m.proficiency![s]!,
            color: s === best?.style ? "var(--accent)" : "color-mix(in srgb, var(--text) 28%, transparent)",
          }))} />
      )}
      <div className="pcard-foot">
        <span className={`pcard-type${m.custom ? "" : " quiet"}`}>{m.custom ? "Mine" : "Starter set"}</span>
        <span className="pcard-actions">
          <a className="icon-btn sm" href={efhubLink(m.name, m.efhubUrl, "managers")} target="_blank" rel="noopener noreferrer"
            aria-label={`${m.name} on efHub (opens in a new tab)`}><Icon name="external" size={16} /></a>
          {m.custom && (
            <button className="icon-btn sm danger" aria-label={`Delete ${m.name}`} onClick={() => { if (confirm(`Delete ${m.name}?`)) actions.deleteManager(m.id); }}>
              <Icon name="trash" size={16} />
            </button>
          )}
        </span>
      </div>
    </article>
  );
}

const blankCard = { name: "", position: "CF" as Position, overall: "80", club: "", cardType: "", playstyle: "", level: "", maxLevel: "", efhubUrl: "" };
const blankMgr = { name: "", formation: "4-3-3", efhubUrl: "", proficiency: {} as Partial<Record<TeamPlaystyle, number>> };
const posInt = (v: string) => { const n = Math.round(Number(v)); return v.trim() && n > 0 ? n : undefined; };

/** Player + manager database: starter set, community cards, and the user's own cards. */
export default function Database() {
  const s = useStore();
  const cloud = useCloud();
  const [q, setQ] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [src, setSrc] = useState<Source>("all");
  const [limit, setLimit] = useState(PAGE);
  const [tab, setTab] = useState<"players" | "managers">("players");
  const [form, setForm] = useState(blankCard);
  const [mgr, setMgr] = useState(blankMgr);
  const [editing, setEditing] = useState<PlayerCard | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- allPlayers reads only these two fields
  const all = useMemo(() => allPlayers(s), [s.players, s.community]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((p) => (!role || roleOf(p.position) === role) && (src === "all" || sourceOf(p) === src))
      .filter((p) => !needle || p.name.toLowerCase().includes(needle) || (p.club ?? "").toLowerCase().includes(needle) || (p.playstyle ?? "").toLowerCase().includes(needle))
      .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
  }, [all, q, role, src]);
  const managers = allManagers(s);

  const cardLinkOk = !form.efhubUrl || !!parseEfhubUrl(form.efhubUrl, "players");
  const mgrLinkOk = !mgr.efhubUrl || !!parseEfhubUrl(mgr.efhubUrl, "managers");
  const resetPaging = () => setLimit(PAGE);

  async function share(p: PlayerCard) {
    setMsg(null);
    try {
      await shareCard(p);
      setMsg({ ok: true, text: `${p.name} shared with the community.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not share the card." });
    }
  }

  return (
    <div className="page">
      <CardDatalists />
      <div className="page-head">
        <div>
          <h1>Database</h1>
          <p className="muted small">{all.length} player cards and {managers.length} managers. Full card details live on efHub, one tap away.</p>
        </div>
        <a className="btn" href={efhubSearchUrl(q, tab)} target="_blank" rel="noopener noreferrer">
          <Icon name="external" size={18} />{q.trim() ? `Search “${q.trim()}” on efHub` : "Open efHub"}
        </a>
      </div>

      <section className="panel">
        <div className="tabs" role="tablist" aria-label="Database sections">
          <button role="tab" aria-selected={tab === "players"} className={tab === "players" ? "active" : ""} onClick={() => setTab("players")}>Players</button>
          <button role="tab" aria-selected={tab === "managers"} className={tab === "managers" ? "active" : ""} onClick={() => setTab("managers")}>Managers</button>
        </div>

        {tab === "players" ? (
          <>
            <div className="db-filters">
              <label className="search-box">
                <Icon name="search" size={18} />
                <input type="search" placeholder="Name, club or playstyle" aria-label="Search players" value={q}
                  onChange={(e) => { setQ(e.target.value); resetPaging(); }} />
              </label>
              <ChipGroup label="Line" value={role} options={ROLES} onChange={(v) => { setRole(v); resetPaging(); }} />
              <ChipGroup label="Source" value={src} options={SOURCES} onChange={(v) => { setSrc(v); resetPaging(); }} />
            </div>
            {msg && <p className={msg.ok ? "ok" : "error"} role="status" style={{ margin: "12px 20px 0" }}>{msg.text}</p>}
            <div className="panel-b">
              {list.length === 0 ? (
                <div className="empty">
                  <h3>No cards match</h3>
                  <p className="muted">Look it up on efHub, then add it below with its efHub link.</p>
                  <a className="btn" href={efhubSearchUrl(q)} target="_blank" rel="noopener noreferrer"><Icon name="external" size={16} />Search efHub</a>
                </div>
              ) : (
                <div className="pcard-grid">
                  {list.slice(0, limit).map((p) => {
                    const inSquad = s.profile.squad.includes(p.id);
                    const source = sourceOf(p);
                    return (
                      <CardTile key={p.id} card={p}>
                        {source === "mine" && cloud.session && (
                          <button className="icon-btn sm" aria-label={`Share ${p.name} with the community`} title="Share to community" onClick={() => share(p)}>
                            <Icon name="share" size={16} />
                          </button>
                        )}
                        <button className="icon-btn sm" aria-label={`Edit ${p.name}`} title="Edit level, playstyle, efHub link" onClick={() => setEditing(p)}>
                          <Icon name="edit" size={16} />
                        </button>
                        {source === "mine" && (
                          <button className="icon-btn sm danger" aria-label={`Delete ${p.name}`} onClick={() => { if (confirm(`Delete ${p.name}?`)) actions.deletePlayer(p.id); }}>
                            <Icon name="trash" size={16} />
                          </button>
                        )}
                        <button className={`icon-btn sm squad-toggle${inSquad ? " on" : ""}`} aria-pressed={inSquad}
                          aria-label={inSquad ? `Remove ${p.name} from squad` : `Add ${p.name} to squad`} title={inSquad ? "In squad" : "Add to squad"}
                          onClick={() => actions.toggleSquad(p.id)}>
                          <Icon name={inSquad ? "squad" : "plus"} size={16} />
                        </button>
                      </CardTile>
                    );
                  })}
                </div>
              )}
              {list.length > limit && (
                <div className="pager">
                  <button className="btn" onClick={() => setLimit(limit + PAGE)}>Show more ({list.length - limit} left)</button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="panel-b">
            <div className="pcard-grid wide">{managers.map((m) => <ManagerTile key={m.id} m={m} />)}</div>
          </div>
        )}
      </section>

      {tab === "players" ? (
        <section className="panel">
          <div className="panel-h"><h2>Add a player card</h2><span className="muted small">Copy the details from the card in eFootball or on efHub</span></div>
          <form className="panel-b stack" onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim() || !cardLinkOk) return;
            actions.savePlayer({
              id: uid("card"), name: form.name.trim(), position: form.position, overall: posInt(form.overall) ?? 0,
              club: form.club.trim() || undefined, cardType: form.cardType.trim() || undefined, playstyle: form.playstyle.trim() || undefined,
              level: posInt(form.level), maxLevel: posInt(form.maxLevel), efhubUrl: form.efhubUrl ? parseEfhubUrl(form.efhubUrl, "players")! : undefined,
            });
            setForm({ ...blankCard, position: form.position });
            setMsg({ ok: true, text: "Card added. Find it under My cards." });
          }}>
            <div className="form-grid">
              <label className="field">Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label className="field">Position
                <select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as Position })}>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select>
              </label>
              <label className="field">Overall<input type="number" min={40} max={110} inputMode="numeric" value={form.overall} onChange={(e) => setForm({ ...form, overall: e.target.value })} /></label>
              <label className="field">Playstyle<input list="playstyles" value={form.playstyle} placeholder="Goal Poacher" onChange={(e) => setForm({ ...form, playstyle: e.target.value })} /></label>
              <label className="field">Card type<input list="cardtypes" value={form.cardType} placeholder="Standard" onChange={(e) => setForm({ ...form, cardType: e.target.value })} /></label>
              <label className="field">Club<input value={form.club} onChange={(e) => setForm({ ...form, club: e.target.value })} /></label>
              <label className="field">Level<input type="number" min={1} max={99} inputMode="numeric" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} /></label>
              <label className="field">Max level<input type="number" min={1} max={99} inputMode="numeric" value={form.maxLevel} onChange={(e) => setForm({ ...form, maxLevel: e.target.value })} /></label>
            </div>
            <label className="field">efHub card link <span className="muted">(optional)</span>
              <input type="url" inputMode="url" placeholder="https://efhub.com/players/…" value={form.efhubUrl}
                onChange={(e) => setForm({ ...form, efhubUrl: e.target.value })} aria-invalid={!cardLinkOk} aria-describedby={cardLinkOk ? undefined : "add-link-err"} />
              {!cardLinkOk && <span id="add-link-err" className="field-err">Paste a link that starts with https://efhub.com/players/</span>}
            </label>
            <div><button className="btn primary" disabled={!form.name.trim() || !cardLinkOk}><Icon name="plus" size={16} />Add card</button></div>
          </form>
        </section>
      ) : (
        <section className="panel">
          <div className="panel-h"><h2>Add a manager</h2><span className="muted small">Proficiency numbers are on the manager card in Game Plan</span></div>
          <form className="panel-b stack" onSubmit={(e) => {
            e.preventDefault();
            if (!mgr.name.trim() || !mgrLinkOk) return;
            const m: Manager = {
              id: uid("mgr"), name: mgr.name.trim(), formation: mgr.formation.trim() || undefined, proficiency: mgr.proficiency, playstyle: "",
              efhubUrl: mgr.efhubUrl ? parseEfhubUrl(mgr.efhubUrl, "managers")! : undefined,
            };
            m.playstyle = bestStyle(m)?.style ?? TEAM_PLAYSTYLES[0];
            actions.saveManager(m);
            setMgr(blankMgr);
          }}>
            <div className="form-grid">
              <label className="field">Name<input required value={mgr.name} onChange={(e) => setMgr({ ...mgr, name: e.target.value })} /></label>
              <label className="field">Formation<input value={mgr.formation} onChange={(e) => setMgr({ ...mgr, formation: e.target.value })} /></label>
            </div>
            <fieldset className="fieldset">
              <legend>Team playstyle proficiency</legend>
              <div className="form-grid">
                {TEAM_PLAYSTYLES.map((st) => (
                  <label key={st} className="field">{st}
                    <input type="number" min={0} max={99} inputMode="numeric" value={mgr.proficiency[st] ?? ""}
                      onChange={(e) => setMgr({ ...mgr, proficiency: { ...mgr.proficiency, [st]: e.target.value === "" ? undefined : Math.min(99, Math.max(0, +e.target.value)) } })} />
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="field">efHub manager link <span className="muted">(optional)</span>
              <input type="url" inputMode="url" placeholder="https://efhub.com/managers/…" value={mgr.efhubUrl}
                onChange={(e) => setMgr({ ...mgr, efhubUrl: e.target.value })} aria-invalid={!mgrLinkOk} aria-describedby={mgrLinkOk ? undefined : "mgr-add-err"} />
              {!mgrLinkOk && <span id="mgr-add-err" className="field-err">Paste a link that starts with https://efhub.com/managers/</span>}
            </label>
            <div><button className="btn primary" disabled={!mgr.name.trim() || !mgrLinkOk}><Icon name="plus" size={16} />Add manager</button></div>
          </form>
        </section>
      )}

      {editing && <CardEditor card={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
