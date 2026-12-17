import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/icons";
import { Pos } from "../components/ui";
import { StillDetector, signature } from "../lib/autoGrab";
import { draftFromExtraction } from "../lib/buildMatch";
import { actions, allPlayers, getState, uid, useStore } from "../lib/store";
import type { Position } from "../lib/types";
import { extractMatch, extractSquad, toImageInput, type ImageInput, type SquadExtraction } from "../lib/vision";

type Mode = "match" | "squad";
interface Shot { id: string; img: ImageInput; source: "Auto" | "Manual" | "Upload" }

const MAX_SHOTS = 8;
const SAMPLE_MS = 600;

export default function Capture() {
  const { apiKey, profile } = useStore();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("match");
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [squad, setSquad] = useState<SquadExtraction | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [auto, setAuto] = useState(true);
  const [over, setOver] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const shotCount = useRef(0);
  shotCount.current = shots.length;
  const canShare = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;
  const full = shots.length >= MAX_SHOTS;

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [stream]);

  const addShot = (img: ImageInput, source: Shot["source"]) =>
    setShots((s) => (s.length >= MAX_SHOTS ? s : [...s, { id: uid("shot"), img, source }]));

  function frameCanvas(): HTMLCanvasElement | null {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return null;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    return c;
  }

  // Auto-grab: sample a tiny greyscale thumbnail; when the picture changes and then
  // holds still (a menu/stats page has opened), keep one full frame. Runs locally, no API cost.
  useEffect(() => {
    if (!stream || !auto) return;
    const det = new StillDetector();
    const small = document.createElement("canvas");
    let alive = true;
    const timer = window.setInterval(async () => {
      const v = videoRef.current;
      if (!v || !v.videoWidth || shotCount.current >= MAX_SHOTS) return;
      if (det.push(signature(v, small), performance.now())) {
        const c = frameCanvas();
        if (c) {
          const img = await toImageInput(c);
          if (alive) addShot(img, "Auto");
        }
      }
    }, SAMPLE_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [stream, auto]);

  async function startShare() {
    setError("");
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
      s.getVideoTracks()[0].addEventListener("ended", () => setStream(null));
      setStream(s);
    } catch {
      setError("Screen sharing was cancelled or blocked.");
    }
  }

  async function grabFrame() {
    const c = frameCanvas();
    if (c) addShot(await toImageInput(c), "Manual");
  }

  async function onFiles(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files).slice(0, MAX_SHOTS - shots.length)) {
      if (f.type.startsWith("image/")) addShot(await toImageInput(f), "Upload");
    }
  }

  async function analyze() {
    setBusy(true);
    setError("");
    setSquad(null);
    try {
      const imgs = shots.map((s) => s.img);
      if (mode === "match") {
        const x = await extractMatch(apiKey, imgs);
        nav("/match/new", { state: { draft: draftFromExtraction(x, profile.teamName) } });
      } else {
        setSquad(await extractSquad(apiKey, imgs));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function importSquad() {
    if (!squad) return;
    const known = allPlayers(getState());
    const ids: string[] = [];
    for (const p of squad.players) {
      const hit = known.find((k) => k.name.toLowerCase() === p.name.toLowerCase() && k.position === p.position);
      if (hit && !hit.custom) { ids.push(hit.id); continue; }
      const id = hit?.id ?? uid("card");
      actions.savePlayer({
        id, name: p.name, position: p.position as Position, overall: p.overall ?? 0,
        cardType: p.cardType ?? undefined,
      });
      ids.push(id);
    }
    const cur = getState().profile;
    actions.setProfile({
      ...cur,
      teamName: squad.teamName || cur.teamName,
      squad: Array.from(new Set([...cur.squad, ...ids])),
    });
    nav("/squad");
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Capture</h1>
          <p className="muted small">Read a finished match or your squad straight from the eFootball screen.</p>
        </div>
        <div className="seg" role="group" aria-label="What to capture">
          <button className={mode === "match" ? "active" : ""} aria-pressed={mode === "match"} onClick={() => setMode("match")}>Match stats</button>
          <button className={mode === "squad" ? "active" : ""} aria-pressed={mode === "squad"} onClick={() => setMode("squad")}>My squad</button>
        </div>
      </div>

      {!apiKey && (
        <p className="notice">
          <span>Reading screenshots needs your Anthropic API key. <Link to="/settings">Add it in Settings</Link>, or <Link to="/match/new">enter a match by hand</Link>.</span>
        </p>
      )}

      <div className="two-col">
        <div className="stack">
          <section className="panel">
            <div className="panel-h">
              <h2><Icon name="monitor" size={18} /> Live screen (PC)</h2>
              {stream && (
                <label className="toggle">
                  <input type="checkbox" className="sr-only" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
                  <span className="switch" aria-hidden="true" />Auto-grab stats screens
                </label>
              )}
            </div>
            <div className="panel-b stack">
              {canShare ? (
                stream ? (
                  <>
                    <div className="preview-wrap">
                      <video ref={videoRef} autoPlay muted playsInline className="preview" aria-label="Shared screen preview" />
                      <span className="live-badge"><i />{auto && !full ? "Watching for stats screens" : "Live"}</span>
                    </div>
                    {auto && (
                      <p className="muted small" aria-live="polite">
                        {full ? "Capture limit reached. Remove one to keep auto-grabbing."
                          : "Open the stats pages one by one. A frame is kept each time a new page settles on screen."}
                      </p>
                    )}
                    <div className="row">
                      <button className="btn primary" onClick={grabFrame} disabled={full}><Icon name="capture" size={16} />Grab frame now</button>
                      <button className="btn" onClick={() => setStream(null)}>Stop sharing</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="muted small">Share the eFootball window. eFScore keeps a frame each time a stats page appears, or grab one yourself.</p>
                    <div><button className="btn primary" onClick={startShare}><Icon name="monitor" size={16} />Start screen share</button></div>
                  </>
                )
              ) : (
                <p className="muted small">Screen sharing is not supported in this browser (most phones). Upload screenshots instead.</p>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-h"><h2><Icon name="upload" size={18} /> Upload screenshots</h2></div>
            <div className="panel-b">
              <label className={`drop ${over ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); void onFiles(e.dataTransfer.files); }}>
                <Icon name="upload" size={28} />
                Drop images here or click to choose
                <span className="muted small">Phone or console screenshots, up to {MAX_SHOTS}</span>
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
              </label>
            </div>
          </section>

          {shots.length > 0 && (
            <section className="panel">
              <div className="panel-h">
                <h2>Captures <span className="chip">{shots.length} / {MAX_SHOTS}</span></h2>
                <button className="btn sm ghost" onClick={() => setShots([])}>Clear all</button>
              </div>
              <div className="panel-b stack">
                <div className="thumbs">
                  {shots.map((s, i) => (
                    <figure key={s.id}>
                      <img src={`data:${s.img.mediaType};base64,${s.img.data}`} alt={`Capture ${i + 1}`} />
                      <figcaption>{s.source}</figcaption>
                      <button aria-label={`Remove capture ${i + 1}`} onClick={() => setShots((x) => x.filter((y) => y.id !== s.id))}>
                        <Icon name="close" size={16} />
                      </button>
                    </figure>
                  ))}
                </div>
                <button className="btn primary wide" onClick={analyze} disabled={busy || !apiKey}>
                  <Icon name="bolt" size={16} />
                  {busy ? "Reading screen…" : mode === "match" ? "Analyze match" : "Analyze squad"}
                </button>
              </div>
            </section>
          )}

          {error && <p className="error" role="alert">{error}</p>}

          {squad && (
            <section className="panel">
              <div className="panel-h">
                <h2>Found {squad.players.length} players{squad.teamName ? ` · ${squad.teamName}` : ""}</h2>
                <button className="btn sm primary" onClick={importSquad}>Add to my squad</button>
              </div>
              <ul className="mini">
                {squad.players.map((p, i) => (
                  <li key={i} className="mini-row">
                    <Pos p={p.position as Position} />
                    <span className="grow"><b>{p.name}</b><small>{[p.overall ? `${p.overall} OVR` : "", p.cardType].filter(Boolean).join(" · ")}</small></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="panel">
          <div className="panel-h"><h3>How it works</h3></div>
          <div className="panel-b small">
            {mode === "match" ? (
              <ol className="steps">
                <li>Finish a match in eFootball.</li>
                <li>Open the <b>Stats</b>, <b>Player ratings</b> and <b>goal summary</b> screens. With screen share on, each one is grabbed automatically.</li>
                <li>Press <b>Analyze match</b>, check the numbers, then save.</li>
              </ol>
            ) : (
              <ol className="steps">
                <li>Open <b>Game Plan</b> or your <b>player list</b>.</li>
                <li>Scroll page by page. Each settled page is grabbed.</li>
                <li>Press <b>Analyze squad</b> to import the players.</li>
              </ol>
            )}
            <p className="muted" style={{ marginTop: ".75rem" }}>
              Auto-grab can also catch menus or pause screens. Remove those before analyzing to save cost.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
