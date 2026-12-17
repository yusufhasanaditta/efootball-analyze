import { useState } from "react";
import { actions, allManagers, allPlayers, uid, useStore } from "../lib/store";
import { POSITIONS, type Position } from "../lib/types";

/** Player + manager database: starter set plus cards the user adds. */
export default function Database() {
  const s = useStore();
  const [q, setQ] = useState("");
  const [pos, setPos] = useState<Position | "">("");
  const [form, setForm] = useState({ name: "", position: "CF" as Position, overall: 80, club: "", cardType: "Standard" });
  const [mgr, setMgr] = useState({ name: "", playstyle: "Quick Counter", formation: "4-3-3" });

  const list = allPlayers(s)
    .filter((p) => (!pos || p.position === pos) && p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.overall - a.overall);

  return (
    <div className="page">
      <h1>Database</h1>
      <p className="muted">Starter cards plus your own. Overall values are approximate: edit or add the cards you own.</p>

      <section className="card">
        <div className="row">
          <input placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={pos} onChange={(e) => setPos(e.target.value as Position | "")} aria-label="Position filter">
            <option value="">All positions</option>
            {POSITIONS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <ul className="plist">
          {list.map((p) => {
            const inSquad = s.profile.squad.includes(p.id);
            return (
              <li key={p.id}>
                <span className="pos">{p.position}</span>
                {p.name}
                <small className="muted">{p.overall || "–"} · {p.club ?? p.cardType ?? ""}{p.custom ? " · yours" : ""}</small>
                <button className={`btn small ${inSquad ? "" : "primary"}`} onClick={() => actions.toggleSquad(p.id)}>{inSquad ? "In squad ✓" : "+ Squad"}</button>
                {p.custom && <button className="icon-btn" aria-label={`Delete ${p.name}`} onClick={() => actions.deletePlayer(p.id)}>×</button>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card">
        <h3>Add player card</h3>
        <div className="form-grid">
          <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Position<select value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value as Position })}>{POSITIONS.map((p) => <option key={p}>{p}</option>)}</select></label>
          <label>Overall<input type="number" value={form.overall} onChange={(e) => setForm({ ...form, overall: Number(e.target.value) })} /></label>
          <label>Club<input value={form.club} onChange={(e) => setForm({ ...form, club: e.target.value })} /></label>
          <label>Card type<input value={form.cardType} onChange={(e) => setForm({ ...form, cardType: e.target.value })} /></label>
        </div>
        <button className="btn primary" disabled={!form.name.trim()} onClick={() => {
          actions.savePlayer({ id: uid("card"), ...form, name: form.name.trim(), club: form.club || undefined });
          setForm({ ...form, name: "" });
        }}>Add card</button>
      </section>

      <section className="card">
        <h3>Managers</h3>
        <ul className="plist">
          {allManagers(s).map((m) => (
            <li key={m.id}>{m.name}<small className="muted">{m.playstyle} · {m.formation ?? ""}</small></li>
          ))}
        </ul>
        <div className="form-grid">
          <label>Name<input value={mgr.name} onChange={(e) => setMgr({ ...mgr, name: e.target.value })} /></label>
          <label>Playstyle
            <select value={mgr.playstyle} onChange={(e) => setMgr({ ...mgr, playstyle: e.target.value })}>
              {["Quick Counter", "Possession Game", "Long Ball Counter", "Out Wide", "Long Ball"].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label>Formation<input value={mgr.formation} onChange={(e) => setMgr({ ...mgr, formation: e.target.value })} /></label>
        </div>
        <button className="btn primary" disabled={!mgr.name.trim()} onClick={() => {
          actions.saveManager({ id: uid("mgr"), ...mgr, name: mgr.name.trim() });
          setMgr({ ...mgr, name: "" });
        }}>Add manager</button>
      </section>
    </div>
  );
}
