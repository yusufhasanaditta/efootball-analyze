import { useMemo, useState } from "react";
import { Icon } from "../components/icons";
import { Pos } from "../components/ui";
import { shareCard, useCloud } from "../lib/cloud";
import { actions, allManagers, allPlayers, uid, useStore } from "../lib/store";
import { POSITIONS, type PlayerCard, type Position } from "../lib/types";

const PAGE = 40;
type Source = "all" | "seed" | "community" | "mine";
const PLAYSTYLES = ["Quick Counter", "Possession Game", "Long Ball Counter", "Out Wide", "Long Ball"];

const sourceOf = (p: PlayerCard): Source => (p.custom ? "mine" : p.community ? "community" : "seed");
const ovrClass = (o: number) => (o >= 90 ? "hi" : o >= 85 ? "mid" : "");

/** Player + manager database: starter set, community cards, and the user's own cards. */
export default function Database() {
  const s = useStore();
  const cloud = useCloud();
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<Position | "">("");
  const [src, setSrc] = useState<Source>("all");
  const [limit, setLimit] = useState(PAGE);
  const [tab, setTab] = useState<"players" | "managers">("players");
  const [form, setForm] = useState({ name: "", position: "CF" as Position, overall: 80, club: "", cardType: "Standard" });
  const [mgr, setMgr] = useState({ name: "", playstyle: "Quick Counter", formation: "4-3-3" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- allPlayers reads only these two fields
  const all = useMemo(() => allPlayers(s), [s.players, s.community]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all
      .filter((p) => (!pos || p.position === pos) && (src === "all" || sourceOf(p) === src))
      .filter((p) => !needle || p.name.toLowerCase().includes(needle) || (p.club ?? "").toLowerCase().includes(needle))
      .sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
  }, [all, q, pos, src]);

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
      <div className="page-head">
        <div>
          <h1>Database</h1>
          <p className="muted small">{all.length} player cards. Overall values are approximate: add or edit the cards you own.</p>
        </div>
      </div>

      <section className="panel">
        <div className="tabs" role="tablist" aria-label="Database sections">
          <button role="tab" aria-selected={tab === "players"} className={tab === "players" ? "active" : ""} onClick={() => setTab("players")}>Players</button>
          <button role="tab" aria-selected={tab === "managers"} className={tab === "managers" ? "active" : ""} onClick={() => setTab("managers")}>Managers</button>
        </div>

        {tab === "players" ? (
          <>
            <div className="filters">
              <input type="search" placeholder="Search name or club" aria-label="Search players" value={q}
                onChange={(e) => { setQ(e.target.value); resetPaging(); }} />
              <select value={pos} onChange={(e) => { setPos(e.target.value as Position | ""); resetPaging(); }} aria-label="Position">
                <option value="">All positions</option>
                {POSITIONS.map((p) => <option key={p}>{p}</option>)}
              </select>
              <select value={src} onChange={(e) => { setSrc(e.target.value as Source); resetPaging(); }} aria-label="Source">
                <option value="all">All sources</option>
                <option value="seed">Starter set</option>
                <option value="community">Community</option>
                <option value="mine">My cards</option>
              </select>
            </div>
            {msg && <p className={msg.ok ? "ok" : "error"} role="status" style={{ margin: ".75rem 1rem" }}>{msg.text}</p>}
            {list.length === 0 ? (
              <div className="empty muted">No players match. Try another search, or add the card below.</div>
            ) : (
              <ul className="mini">
                {list.slice(0, limit).map((p) => {
                  const inSquad = s.profile.squad.includes(p.id);
                  const source = sourceOf(p);
                  return (
                    <li key={p.id} className="mini-row">
                      <span className={`ovr ${ovrClass(p.overall)}`} aria-label={`Overall ${p.overall}`}>{p.overall || "–"}</span>
                      <Pos p={p.position} />
                      <span className="grow">
                        <b>{p.name}</b>
                        <small>{[p.club, p.nationality, p.cardType].filter(Boolean).join(" · ")}</small>
                      </span>
                      {source !== "seed" && <span className={`chip ${source === "mine" ? "blue" : ""}`}>{source === "mine" ? "Mine" : "Community"}</span>}
                      {source === "mine" && cloud.session && (
                        <button className="icon-btn" aria-label={`Share ${p.name} with the community`} title="Share to community" onClick={() => share(p)}>
                          <Icon name="share" size={18} />
                        </button>
                      )}
                      {source === "mine" && (
                        <button className="icon-btn danger" aria-label={`Delete ${p.name}`} onClick={() => { if (confirm(`Delete ${p.name}?`)) actions.deletePlayer(p.id); }}>
                          <Icon name="trash" size={18} />
                        </button>
                      )}
                      <button className={`btn sm ${inSquad ? "" : "primary"}`} aria-pressed={inSquad} onClick={() => actions.toggleSquad(p.id)}>
                        {inSquad ? "In squad" : <><Icon name="plus" size={14} />Squad</>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {list.length > limit && (
              <div className="pager">
                <button className="btn" onClick={() => setLimit(limit + PAGE)}>Show more ({list.length - limit} left)</button>
              </div>
            )}
          </>
        ) : (
          <ul className="mini">
            {allManagers(s).map((m) => (
              <li key={m.id} className="mini-row">
                <span className="avatar" style={{ width: 36, height: 36, fontSize: ".8rem" }} aria-hidden="true"><Icon name="user" size={18} /></span>
                <span className="grow"><b>{m.name}</b><small>{m.playstyle}{m.formation ? ` · ${m.formation}` : ""}</small></span>
                {m.custom && <span className="chip blue">Mine</span>}
                {m.custom && (
                  <button className="icon-btn danger" aria-label={`Delete ${m.name}`} onClick={() => { if (confirm(`Delete ${m.name}?`)) actions.deleteManager(m.id); }}>
                    <Icon name="trash" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {tab === "players" ? (
        <section className="panel">
          <div className="panel-h"><h2>Add player card</h2></div>
          <form className="panel-b stack" onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim()) return;
            actions.savePlayer({ id: uid("card"), ...form, name: form.name.trim(), club: form.club.trim() || undefined });
            setForm({ ...form, name: "" });
            setMsg({ ok: true, text: "Card added." });
          }}>
            <div className="form-grid">
              <label className="field">Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label className="field">Position
                <select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as Position })}>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select>
              </label>
              <label className="field">Overall<input type="number" min={40} max={110} value={form.overall} onChange={(e) => setForm({ ...form, overall: Number(e.target.value) || 0 })} /></label>
              <label className="field">Club<input value={form.club} onChange={(e) => setForm({ ...form, club: e.target.value })} /></label>
              <label className="field">Card type<input value={form.cardType} onChange={(e) => setForm({ ...form, cardType: e.target.value })} /></label>
            </div>
            <div><button className="btn primary" disabled={!form.name.trim()}><Icon name="plus" size={16} />Add card</button></div>
          </form>
        </section>
      ) : (
        <section className="panel">
          <div className="panel-h"><h2>Add manager</h2></div>
          <form className="panel-b stack" onSubmit={(e) => {
            e.preventDefault();
            if (!mgr.name.trim()) return;
            actions.saveManager({ id: uid("mgr"), ...mgr, name: mgr.name.trim() });
            setMgr({ ...mgr, name: "" });
          }}>
            <div className="form-grid">
              <label className="field">Name<input required value={mgr.name} onChange={(e) => setMgr({ ...mgr, name: e.target.value })} /></label>
              <label className="field">Playstyle
                <select value={mgr.playstyle} onChange={(e) => setMgr({ ...mgr, playstyle: e.target.value })}>
                  {PLAYSTYLES.map((x) => <option key={x}>{x}</option>)}
                </select>
              </label>
              <label className="field">Formation<input value={mgr.formation} onChange={(e) => setMgr({ ...mgr, formation: e.target.value })} /></label>
            </div>
            <div><button className="btn primary" disabled={!mgr.name.trim()}><Icon name="plus" size={16} />Add manager</button></div>
          </form>
        </section>
      )}
    </div>
  );
}
