import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { Icon } from "../components/icons";
import { getConfig, saveConfig, signIn, signOut, syncNow, useCloud } from "../lib/cloud";
import { isNativeApp } from "../lib/native";
import { actions, useStore } from "../lib/store";

const RELEASES = "https://github.com/yusufhasanaditta/efootball-analyze/releases/latest";

/** The phone apps: Android auto-capture now, iPhone later. */
function AppSection() {
  const native = isNativeApp();
  return (
    <section className="panel" id="android">
      <div className="panel-h"><h2><Icon name="phone" size={18} /> Phone app</h2>{native && <span className="chip blue">Installed</span>}</div>
      <div className="panel-b stack">
        <div className="app-row">
          <span className="app-mark" aria-hidden="true"><Icon name="record" size={20} /></span>
          <div className="grow">
            <b>Android: automatic capture</b>
            <p className="muted small">
              Start capture in the app, switch to eFootball and play. The app watches the screen in the background and keeps each
              stats, ratings or squad page when it settles. Next time you open the dashboard, it reads them into matches.
              Frames stay on the phone until they are read, and only those frames go to the Anthropic API.
            </p>
          </div>
        </div>
        {!native && (
          <ol className="steps small">
            <li>Download <b>eFScore.apk</b> from the latest release on your Android phone.</li>
            <li>Open it and allow installs from your browser when Android asks.</li>
            <li>Open eFScore, add your API key here, then tap <b>Start capture</b> on the dashboard.</li>
          </ol>
        )}
        {!native && <div><a className="btn primary" href={RELEASES} target="_blank" rel="noopener noreferrer"><Icon name="download" size={16} />Download for Android</a></div>}
        <p className="muted small">
          If eFootball blocks screen capture on your phone, frames come out black and the app tells you. The screen recorder upload on Capture still works.
        </p>
        <div className="app-row">
          <span className="app-mark quiet" aria-hidden="true"><Icon name="phone" size={20} /></span>
          <div className="grow">
            <b>iPhone: planned</b>
            <p className="muted small">
              iOS lets apps see other apps only through a screen broadcast (ReplayKit), which needs a native iPhone build and an Apple developer account.
              Until then, use the iPhone screen recorder and upload the video on Capture.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function CloudSection() {
  const c = useCloud();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cfg = getConfig();
  const [showCfg, setShowCfg] = useState(!cfg);
  const [url, setUrl] = useState(cfg?.url ?? "");
  const [anon, setAnon] = useState(cfg?.anonKey ?? "");

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await signIn(email.trim()); setSent(true); }
    catch (x) { setErr(x instanceof Error ? x.message : "Could not send the sign-in link."); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel" id="cloud">
      <div className="panel-h">
        <h2><Icon name="cloud" size={18} /> Cloud account and sync</h2>
        {c.session ? <span className="chip blue">Signed in</span> : <span className="chip">{c.configured ? "Signed out" : "Local only"}</span>}
      </div>
      <div className="panel-b stack">
        {!c.configured ? (
          <p className="muted small">Cloud sync is not set up on this site. Your data stays in this browser. To sync across devices, connect a Supabase project below.</p>
        ) : c.session ? (
          <>
            <p className="small">
              Signed in as <b>{c.session.user.email}</b>. Matches, cards, managers and your squad sync automatically.
              {c.lastSync && <> Last sync {new Date(c.lastSync).toLocaleTimeString()}.</>}
            </p>
            {c.error && <p className="error" role="alert">Sync failed: {c.error}</p>}
            <div className="row">
              <button className="btn primary" disabled={c.syncing} onClick={() => void syncNow()}>
                <Icon name="sync" size={16} />{c.syncing ? "Syncing…" : "Sync now"}
              </button>
              <button className="btn" onClick={() => void signOut()}>Sign out</button>
            </div>
          </>
        ) : sent ? (
          <p className="ok" role="status">Check your inbox. Open the link on this device to finish signing in.</p>
        ) : (
          <form className="row" onSubmit={send}>
            <label className="sr-only" htmlFor="email">Email</label>
            <input id="email" type="email" required autoComplete="email" placeholder="you@example.com" value={email}
              onChange={(e) => setEmail(e.target.value)} style={{ flex: "1 1 240px" }} />
            <button className="btn primary" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in link"}</button>
          </form>
        )}
        {err && <p className="error" role="alert">{err}</p>}

        <div>
          <button className="btn ghost sm" aria-expanded={showCfg} onClick={() => setShowCfg(!showCfg)}>
            <Icon name="chevron" size={16} style={{ transform: showCfg ? "rotate(90deg)" : undefined }} />Supabase connection
          </button>
        </div>
        {showCfg && (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); saveConfig(url.trim() && anon.trim() ? { url: url.trim(), anonKey: anon.trim() } : null); }}>
            <p className="muted small">
              Create a free project at supabase.com, run <code>supabase/schema.sql</code> from this repo in its SQL editor, and
              add this page's address to Auth → URL configuration. Then paste the project URL and the anon (public) key.
              The anon key is safe to expose: row-level security keeps each account's data private.
            </p>
            <div className="form-grid">
              <label className="field">Project URL<input type="url" placeholder="https://xyz.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
              <label className="field">Anon key<input autoComplete="off" value={anon} onChange={(e) => setAnon(e.target.value)} /></label>
            </div>
            <div className="row">
              <button className="btn">Save and reload</button>
              {cfg && <button type="button" className="btn ghost danger" onClick={() => saveConfig(null)}>Use site default</button>}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

export default function Settings() {
  const { apiKey, theme } = useStore();
  const [key, setKey] = useState(apiKey);
  const [msg, setMsg] = useState("");
  const { hash } = useLocation();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" }); }, [hash]);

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
      setMsg("That file is not a valid eFScore backup.");
    }
  }

  return (
    <div className="page">
      <div className="page-head"><div><h1>Settings</h1><p className="muted small">Phone app, screen reading, sync and backups</p></div></div>
      <div className="two-col">
        <div className="stack">
          <AppSection />
          <CloudSection />

          <section className="panel">
            <div className="panel-h"><h2><Icon name="bolt" size={18} /> Screen reading (Anthropic API key)</h2>{apiKey && <span className="chip blue">Key saved</span>}</div>
            <div className="panel-b stack">
              <p className="muted small">
                eFScore reads your eFootball screenshots with Claude vision. Create a key at console.anthropic.com and paste it here.
                The key is saved only in this browser, is never synced or exported, and is sent only to api.anthropic.com. Each analysis costs a few cents on your account.
              </p>
              <p className="notice small">Use this only on your own device: anyone with access to this browser can read the key. Set a spend limit on the key in the Anthropic Console.</p>
              <form className="row" onSubmit={(e) => { e.preventDefault(); actions.setApiKey(key); setMsg("Key saved."); }}>
                <label className="sr-only" htmlFor="apikey">API key</label>
                <input id="apikey" type="password" autoComplete="off" placeholder="sk-ant-..." value={key} onChange={(e) => setKey(e.target.value)} style={{ flex: "1 1 240px" }} />
                <button className="btn primary">Save</button>
                {apiKey && <button type="button" className="btn danger" onClick={() => { actions.setApiKey(""); setKey(""); setMsg("Key removed."); }}>Remove</button>}
              </form>
            </div>
          </section>

          <section className="panel">
            <div className="panel-h"><h2>Backup</h2></div>
            <div className="panel-b stack">
              <p className="muted small">Download all matches, cards and your squad as a file, or restore one. The API key is not included.</p>
              <div className="row">
                <button className="btn" onClick={download}><Icon name="upload" size={16} style={{ transform: "rotate(180deg)" }} />Export backup</button>
                <label className="btn"><Icon name="upload" size={16} />Import backup<input type="file" accept="application/json" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
              </div>
            </div>
          </section>
          {msg && <p className="ok" role="status">{msg}</p>}
        </div>

        <aside className="stack">
          <section className="panel">
            <div className="panel-h"><h3>Appearance</h3></div>
            <div className="panel-b">
              <div className="seg" role="group" aria-label="Theme">
                <button className={theme === "light" ? "active" : ""} aria-pressed={theme === "light"} onClick={() => actions.setTheme("light")}><Icon name="sun" size={16} />Light</button>
                <button className={theme === "dark" ? "active" : ""} aria-pressed={theme === "dark"} onClick={() => actions.setTheme("dark")}><Icon name="moon" size={16} />Dark</button>
              </div>
            </div>
          </section>
          <section className="panel">
            <div className="panel-h"><h3>About ratings</h3></div>
            <div className="panel-b stack small">
              <p className="muted">
                Ratings run from 3.0 to 10.0 and start at 6.0. Goals, assists, key passes, shots on target, tackles,
                interceptions, saves and pass accuracy add to the score, weighted by position. Goals conceded, cards and defeats lower it.
                When the in-game rating is known, it is blended in at 40%.
              </p>
              <p className="muted">Stats that eFootball doesn't show per player are estimated from team totals and shown in italics.</p>
              <p className="muted">eFScore is a fan-made tool. It is not affiliated with KONAMI or eFootball™.</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
