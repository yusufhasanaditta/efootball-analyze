import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { draftFromMatch, emptyDraft, finalizeDraft, type Draft, type DraftPlayer } from "../lib/buildMatch";
import { actions, allPlayers, getState, uid, useStore } from "../lib/store";
import { POSITIONS, PLAYER_STAT_LABELS, TEAM_STAT_LABELS, type MatchEvent, type PlayerStats, type Position, type TeamStats } from "../lib/types";

const n = (v: string) => (v === "" ? 0 : Number(v));

/** ISO (UTC) -> value for <input type="datetime-local"> in the user's own timezone. */
const toLocalInput = (iso: string) => {
  const t = new Date(iso);
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Review / edit form. Used after screen reading, for manual entry, and to edit saved matches. */
export default function MatchEditor() {
  const { id } = useParams();
  const loc = useLocation();
  const nav = useNavigate();
  const store = useStore();
  const existing = id ? store.matches.find((m) => m.id === id) : undefined;

  const [d, setD] = useState<Draft>(() => {
    const fromCapture = (loc.state as { draft?: Draft } | null)?.draft;
    if (fromCapture) return fromCapture;
    if (existing) return draftFromMatch(existing);
    return emptyDraft(getState().profile.teamName);
  });

  const up = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setStat = (side: "home" | "away", k: keyof TeamStats, v: number) =>
    setD((x) => ({ ...x, stats: { ...x.stats, [side]: { ...x.stats[side], [k]: v } } }));
  const setPlayer = (i: number, patch: Partial<DraftPlayer>) =>
    setD((x) => ({ ...x, players: x.players.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const setEvent = (i: number, patch: Partial<MatchEvent>) =>
    setD((x) => ({ ...x, events: x.events.map((e, j) => (j === i ? { ...e, ...patch } : e)) }));

  function addSquad() {
    const s = getState();
    const cards = allPlayers(s).filter((c) => s.profile.squad.includes(c.id));
    const have = new Set(d.players.map((p) => p.name));
    const add = cards.filter((c) => !have.has(c.name)).map((c): DraftPlayer => ({
      name: c.name, position: c.position, side: d.userSide, minutes: 90, goals: 0, assists: 0,
      gameRating: null, known: {}, yellow: false, red: false,
    }));
    up({ players: [...d.players, ...add] });
  }

  function save() {
    const m = finalizeDraft(d, existing?.id ?? uid("m"));
    actions.saveMatch(m);
    nav(`/match/${m.id}`, { replace: true });
  }

  return (
    <div className="page">
      <h1>{existing ? "Edit match" : d.source === "vision" ? "Check what was read" : "New match"}</h1>
      {d.source === "vision" && <p className="muted">Read from your screenshots. Fix anything wrong before saving.</p>}

      <section className="card form-grid">
        <label>Competition<input value={d.competition} onChange={(e) => up({ competition: e.target.value })} /></label>
        <label>Date<input type="datetime-local" value={toLocalInput(d.date)} onChange={(e) => {
          const t = new Date(e.target.value);
          if (!Number.isNaN(t.getTime())) up({ date: t.toISOString() });
        }} /></label>
        <label>My team is
          <select value={d.userSide} onChange={(e) => up({ userSide: e.target.value as "home" | "away" })}>
            <option value="home">Home</option><option value="away">Away</option>
          </select>
        </label>
      </section>

      <section className="card">
        <div className="score-edit">
          <input aria-label="Home team" value={d.home.name} onChange={(e) => up({ home: { ...d.home, name: e.target.value } })} />
          <input aria-label="Home score" type="number" min={0} className="num" value={d.home.score} onChange={(e) => up({ home: { ...d.home, score: n(e.target.value) } })} />
          <span>-</span>
          <input aria-label="Away score" type="number" min={0} className="num" value={d.away.score} onChange={(e) => up({ away: { ...d.away, score: n(e.target.value) } })} />
          <input aria-label="Away team" value={d.away.name} onChange={(e) => up({ away: { ...d.away, name: e.target.value } })} />
        </div>
        <h3>Team stats</h3>
        <div className="stat-edit">
          {(Object.keys(TEAM_STAT_LABELS) as (keyof TeamStats)[]).map((k) => (
            <div key={k} className="stat-edit-row">
              <input type="number" min={0} aria-label={`Home ${TEAM_STAT_LABELS[k]}`} value={d.stats.home[k]} onChange={(e) => setStat("home", k, n(e.target.value))} />
              <span>{TEAM_STAT_LABELS[k]}</span>
              <input type="number" min={0} aria-label={`Away ${TEAM_STAT_LABELS[k]}`} value={d.stats.away[k]} onChange={(e) => setStat("away", k, n(e.target.value))} />
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="row-between">
          <h3>Players ({d.players.length})</h3>
          <div className="row">
            <button className="btn" onClick={addSquad}>+ My squad</button>
            <button className="btn" onClick={() => up({ players: [...d.players, { name: "", position: "CMF", side: d.userSide, minutes: 90, goals: 0, assists: 0, gameRating: null, known: {}, yellow: false, red: false }] })}>+ Player</button>
          </div>
        </div>
        <p className="muted small">Leave per-player stats empty to estimate them from team totals.</p>
        <datalist id="player-names">{allPlayers(store).map((c) => <option key={c.id} value={c.name} />)}</datalist>
        <div className="table-wrap">
          <table className="edit-table">
            <thead>
              <tr>
                <th>Side</th><th>Name</th><th>Pos</th><th>Min</th><th>G</th><th>A</th><th>Game rating</th>
                {(Object.keys(PLAYER_STAT_LABELS) as (keyof PlayerStats)[]).map((k) => <th key={k} title={PLAYER_STAT_LABELS[k]}>{PLAYER_STAT_LABELS[k]}</th>)}
                <th>🟨</th><th>🟥</th><th />
              </tr>
            </thead>
            <tbody>
              {d.players.map((p, i) => (
                <tr key={i}>
                  <td><select value={p.side} onChange={(e) => setPlayer(i, { side: e.target.value as "home" | "away" })}><option value="home">H</option><option value="away">A</option></select></td>
                  <td><input list="player-names" value={p.name} onChange={(e) => setPlayer(i, { name: e.target.value })} /></td>
                  <td><select value={p.position} onChange={(e) => setPlayer(i, { position: e.target.value as Position })}>{POSITIONS.map((x) => <option key={x}>{x}</option>)}</select></td>
                  <td><input type="number" className="num" value={p.minutes} onChange={(e) => setPlayer(i, { minutes: n(e.target.value) })} /></td>
                  <td><input type="number" className="num" value={p.goals} onChange={(e) => setPlayer(i, { goals: n(e.target.value) })} /></td>
                  <td><input type="number" className="num" value={p.assists} onChange={(e) => setPlayer(i, { assists: n(e.target.value) })} /></td>
                  <td><input type="number" step="0.1" className="num" value={p.gameRating ?? ""} onChange={(e) => setPlayer(i, { gameRating: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                  {(Object.keys(PLAYER_STAT_LABELS) as (keyof PlayerStats)[]).map((k) => (
                    <td key={k}>
                      <input type="number" className="num" placeholder="est" value={p.known[k] ?? ""}
                        onChange={(e) => {
                          const known = { ...p.known };
                          if (e.target.value === "") delete known[k]; else known[k] = Number(e.target.value);
                          setPlayer(i, { known });
                        }} />
                    </td>
                  ))}
                  <td><input type="checkbox" checked={p.yellow} onChange={(e) => setPlayer(i, { yellow: e.target.checked })} /></td>
                  <td><input type="checkbox" checked={p.red} onChange={(e) => setPlayer(i, { red: e.target.checked })} /></td>
                  <td><button className="icon-btn" aria-label="Remove player" onClick={() => up({ players: d.players.filter((_, j) => j !== i) })}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="row-between">
          <h3>Events</h3>
          <button className="btn" onClick={() => up({ events: [...d.events, { minute: 0, type: "goal", side: d.userSide, player: "" }] })}>+ Event</button>
        </div>
        {d.events.map((e, i) => (
          <div key={i} className="event-edit">
            <input type="number" className="num" aria-label="Minute" value={e.minute} onChange={(x) => setEvent(i, { minute: n(x.target.value) })} />
            <select value={e.type} onChange={(x) => setEvent(i, { type: x.target.value as MatchEvent["type"] })}>
              <option value="goal">Goal</option><option value="own_goal">Own goal</option><option value="yellow">Yellow</option><option value="red">Red</option>
            </select>
            <select value={e.side} onChange={(x) => setEvent(i, { side: x.target.value as "home" | "away" })}><option value="home">Home</option><option value="away">Away</option></select>
            <input list="player-names" placeholder="Player" value={e.player} onChange={(x) => setEvent(i, { player: x.target.value })} />
            <input list="player-names" placeholder="Assist" value={e.assist ?? ""} onChange={(x) => setEvent(i, { assist: x.target.value || undefined })} />
            <button className="icon-btn" aria-label="Remove event" onClick={() => up({ events: d.events.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
      </section>

      <div className="row">
        <button className="btn primary" onClick={save} disabled={d.players.some((p) => !p.name.trim())}>Save match</button>
        <button className="btn" onClick={() => nav(-1)}>Cancel</button>
      </div>
    </div>
  );
}
