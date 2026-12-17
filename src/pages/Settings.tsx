import { useState } from "react";
import { actions, useStore } from "../lib/store";

export default function Settings() {
  const { apiKey } = useStore();
  const [key, setKey] = useState(apiKey);
  const [msg, setMsg] = useState("");

  function download() {
    const blob = new Blob([actions.exportAll()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `efscore-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function upload(f: File | undefined) {
    if (!f) return;
    try {
      actions.importAll(await f.text());
      setMsg("Backup restored.");
    } catch {
      setMsg("That file is not a valid backup.");
    }
  }

  return (
    <div className="page">
      <h1>Settings</h1>

      <section className="card">
        <h3>Screen reading (Anthropic API key)</h3>
        <p className="muted small">
          eFScore reads your eFootball screenshots with Claude vision. Create a key at console.anthropic.com and paste it here.
          The key is saved only in this browser and sent only to api.anthropic.com. Each analysis costs a few cents on your account.
        </p>
        <p className="warn small">Use this only on your own device. Anyone with access to this browser can read the key. Set a spend limit on the key in the Anthropic Console.</p>
        <div className="row">
          <input type="password" autoComplete="off" placeholder="sk-ant-..." value={key} onChange={(e) => setKey(e.target.value)} />
          <button className="btn primary" onClick={() => { actions.setApiKey(key); setMsg("Key saved."); }}>Save</button>
          {apiKey && <button className="btn danger" onClick={() => { actions.setApiKey(""); setKey(""); setMsg("Key removed."); }}>Remove</button>}
        </div>
      </section>

      <section className="card">
        <h3>Your data</h3>
        <p className="muted small">Matches, squad and cards are stored in this browser. Export a backup to move them to another device.</p>
        <div className="row">
          <button className="btn" onClick={download}>Export backup</button>
          <label className="btn">Import backup<input type="file" accept="application/json" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
        </div>
      </section>

      <section className="card">
        <h3>About ratings</h3>
        <p className="muted small">
          eFScore ratings run from 3.0 to 10.0 and start at 6.0. Goals, assists, key passes, shots on target, tackles,
          interceptions, saves and pass accuracy add to the score, weighted by position. Goals conceded, cards and defeats lower it.
          When the in-game rating is known, it is blended in at 40%. Stats that eFootball doesn't show per player are estimated from team totals and marked "est.".
        </p>
        <p className="muted small">eFScore is a fan-made tool. It is not affiliated with KONAMI or eFootball™.</p>
      </section>

      {msg && <p className="ok" role="status">{msg}</p>}
    </div>
  );
}
