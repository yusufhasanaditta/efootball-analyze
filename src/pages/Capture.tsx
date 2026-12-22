import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AutoCaptureCard } from "../components/AutoCapture";
import { Icon } from "../components/icons";
import { isNativeApp } from "../lib/native";
import { Pos } from "../components/ui";
import { StillDetector, signature } from "../lib/autoGrab";
import { draftFromExtraction, emptyDraft } from "../lib/buildMatch";
import { DEFAULT_RECT, findDots, isGameplay, readRect, sampleColor, toHex, type RadarCalib, type RGB } from "../lib/radar";
import { frameToCanvas, loadVideo, releaseVideo, scanVideo, seek } from "../lib/videoScan";
import { FORMATION_NAMES } from "../lib/dreamteam";
import { actions, allManagers, allPlayers, getState, uid, useStore } from "../lib/store";
import type { Manager, Movement, Position, TeamPlaystyle } from "../lib/types";
import { activeReader, extractMatch, extractSquad, READER_LABEL } from "../lib/reader";
import { toImageInput, type ImageInput, type SquadExtraction } from "../lib/vision";

type Mode = "match" | "squad";
interface Shot { id: string; img: ImageInput; source: "Auto" | "Manual" | "Upload" | "Video" }

const MAX_SHOTS = 8;
const SAMPLE_MS = 600;

export default function Capture() {
  const store = useStore();
  const { profile } = store;
  const reader = activeReader(store);
  const [progress, setProgress] = useState("");
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const mode: Mode = params.get("mode") === "squad" ? "squad" : "match";
  const setMode = (m: Mode) => setParams(m === "squad" ? { mode: "squad" } : {}, { replace: true });
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [squad, setSquad] = useState<SquadExtraction | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [auto, setAuto] = useState(true);
  const [over, setOver] = useState(false);
  const [rec, setRec] = useState<HTMLVideoElement | null>(null);
  const [recName, setRecName] = useState("");
  const [track, setTrack] = useState(true);
  const [calib, setCalib] = useState<RadarCalib>(() => loadCalib());
  const [scan, setScan] = useState<{ p: number; screens: number } | null>(null);
  const [movement, setMovement] = useState<Movement | null>(null);
  const [scanNote, setScanNote] = useState("");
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

  useEffect(() => () => { if (rec) releaseVideo(rec); }, [rec]);
  useEffect(() => { localStorage.setItem(CALIB_KEY, JSON.stringify(calib)); }, [calib]);

  async function onVideo(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    setError("");
    setMovement(null);
    setScanNote("");
    try {
      setRec(await loadVideo(f));
      setRecName(f.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function runScan() {
    if (!rec) return;
    setError("");
    setScanNote("");
    let screens = 0;
    setScan({ p: 0, screens: 0 });
    try {
      const mv = await scanVideo(rec, {
        calib: mode === "match" && track ? calib : null,
        onProgress: (p) => setScan({ p, screens }),
        onScreen: async (frame) => {
          if (shotCount.current >= MAX_SHOTS) return false;
          addShot(await toImageInput(frame), "Video");
          screens++;
          return shotCount.current + 1 < MAX_SHOTS;
        },
      });
      setMovement(mv);
      setScanNote(
        `Found ${screens} still ${screens === 1 ? "screen" : "screens"}` +
          (mode === "match" && track ? (mv ? ` and tracked ${mv.samples} radar frames.` : ". No radar dots were found: check the radar box and colours.") : "."),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setScan(null);
    }
  }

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
    setProgress("");
    try {
      const imgs = shots.map((s) => s.img);
      if (mode === "match") {
        const x = await extractMatch(imgs, setProgress);
        const draft = draftFromExtraction(x, profile.teamName);
        nav("/match/new", { state: { draft: movement ? { ...draft, movement } : draft } });
      } else {
        setSquad(await extractSquad(imgs, setProgress));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  function importSquad() {
    if (!squad) return;
    const st = getState();
    const known = allPlayers(st);
    const ids: string[] = [];
    for (const p of squad.players) {
      const hit = known.find((k) => k.name.toLowerCase() === p.name.toLowerCase() && k.position === p.position);
      // Keep the screen's details; anything the screen did not show stays as it was.
      const card = {
        ...(hit ?? {}),
        id: hit?.id ?? uid("card"), name: hit?.name ?? p.name, position: p.position as Position,
        overall: p.overall ?? hit?.overall ?? 0,
        cardType: p.cardType ?? hit?.cardType, playstyle: p.playstyle ?? hit?.playstyle,
        level: p.level ?? hit?.level, maxLevel: p.maxLevel ?? hit?.maxLevel,
        skills: p.skills.length ? p.skills : hit?.skills,
      };
      const changed = !hit || (["overall", "cardType", "playstyle", "level", "maxLevel"] as const).some((k) => card[k] !== hit[k]) || card.skills !== hit.skills;
      if (changed) actions.savePlayer(card);
      ids.push(card.id);
    }
    const cur = getState().profile;
    let managerId = cur.managerId;
    if (squad.managerName) {
      const name = squad.managerName.trim().toLowerCase();
      const found = allManagers(st).find((m) => m.name.toLowerCase() === name);
      const proficiency = Object.fromEntries(squad.managerProficiency.map((x) => [x.playstyle, Math.round(x.value)])) as Partial<Record<TeamPlaystyle, number>>;
      const hasProf = squad.managerProficiency.length > 0;
      const best = hasProf ? [...squad.managerProficiency].sort((a, b) => b.value - a.value)[0].playstyle : undefined;
      if (!found || hasProf) {
        const m: Manager = {
          ...(found ?? { id: uid("mgr"), name: squad.managerName.trim(), playstyle: best ?? "" }),
          ...(hasProf ? { proficiency: { ...found?.proficiency, ...proficiency } } : {}),
          ...(squad.formation ? { formation: squad.formation } : {}),
        };
        actions.saveManager(m);
        managerId = m.id;
      } else managerId = found.id;
    }
    actions.setProfile({
      ...cur,
      teamName: squad.teamName || cur.teamName,
      managerId,
      formation: squad.formation && FORMATION_NAMES.includes(squad.formation) ? squad.formation : cur.formation,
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

      <p className="notice">
        <span>
          Reader: <b>{READER_LABEL[reader]}</b>.{" "}
          {reader === "ocr"
            ? <>Free and private, screenshots stay on this device. Check the draft before saving; <Link to="/settings">a free Gemini key</Link> reads more accurately.</>
            : <>Screenshots are sent to {reader === "gemini" ? "Google" : "Anthropic"} with your own key. <Link to="/settings">Change in Settings</Link>.</>}
        </span>
      </p>

      {mode === "match" && <AutoCaptureCard />}

      <div className="two-col">
        <div className="stack">
          <section className="panel">
            <div className="panel-h">
              <h2><Icon name="capture" size={18} /> Screen recording</h2>
              <span className="chip">Phone</span>
            </div>
            <div className="panel-b stack">
              {!rec ? (
                <>
                  <p className="muted small">
                    Turn on your phone's screen recorder before kick-off. After the final whistle open <b>Stats</b>, <b>Player ratings</b> and the <b>summary</b>, then stop recording and pick the video here.
                    {mode === "match" && " eFScore keeps the stats screens and reads the radar to track how both teams moved."}
                  </p>
                  <label className="drop">
                    <Icon name="upload" size={28} />
                    Choose screen recording
                    <span className="muted small">MP4 or MOV from your gallery. Stays on this device.</span>
                    <input type="file" accept="video/*" className="sr-only" onChange={(e) => { void onVideo(e.target.files); e.target.value = ""; }} />
                  </label>
                </>
              ) : (
                <>
                  <div className="row-between">
                    <span className="small"><b>{recName}</b> <span className="muted">· {Math.floor(rec.duration / 60)}:{String(Math.round(rec.duration % 60)).padStart(2, "0")}</span></span>
                    <button className="btn sm ghost" disabled={!!scan} onClick={() => { setRec(null); setMovement(null); setScanNote(""); }}>Change</button>
                  </div>
                  {mode === "match" && (
                    <label className="toggle">
                      <input type="checkbox" className="sr-only" checked={track} onChange={(e) => setTrack(e.target.checked)} />
                      <span className="switch" aria-hidden="true" />Track team movement from the radar
                    </label>
                  )}
                  {mode === "match" && track && <RadarSetup video={rec} calib={calib} setCalib={setCalib} disabled={!!scan} />}
                  {scan ? (
                    <div className="progress" role="progressbar" aria-valuenow={Math.round(scan.p * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Scanning recording">
                      <span style={{ width: `${scan.p * 100}%` }} />
                      <em>Scanning… {Math.round(scan.p * 100)}%</em>
                    </div>
                  ) : (
                    <button className="btn primary wide" onClick={runScan} disabled={full}><Icon name="bolt" size={16} />Scan recording</button>
                  )}
                  {scanNote && <p className="small" aria-live="polite">{scanNote}</p>}
                  {movement && (
                    <p className="notice ok">
                      <span>Movement data ready ({movement.samples} radar frames). It is saved with the match.
                        {" "}No stats screen? <button className="linkish" onClick={() => nav("/match/new", { state: { draft: { ...emptyDraft(profile.teamName), movement } } })}>Enter the stats by hand</button> and keep the heatmap.
                      </span>
                    </p>
                  )}
                </>
              )}
            </div>
          </section>

          {canShare && <section className="panel">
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
              ) : null}
            </div>
          </section>}

          <section className="panel">
            <div className="panel-h"><h2><Icon name="upload" size={18} /> Upload screenshots</h2></div>
            <div className="panel-b">
              <label className={`drop ${over ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); void onFiles(e.dataTransfer.files); }}>
                <Icon name="upload" size={28} />
                Choose screenshots
                <span className="muted small">From your gallery, or drop them here. Up to {MAX_SHOTS}.</span>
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
                <button className="btn primary wide" onClick={analyze} disabled={busy}>
                  <Icon name="bolt" size={16} />
                  {busy ? (progress || "Reading screen…") : mode === "match" ? "Analyze match" : "Analyze squad"}
                </button>
              </div>
            </section>
          )}

          {error && <p className="error" role="alert">{error}</p>}

          {squad && (
            <section className="panel">
              <div className="panel-h">
                <h2>Found {squad.players.length} players{squad.teamName ? ` · ${squad.teamName}` : ""}</h2>
                {(squad.managerName || squad.formation) && <span className="muted small">{[squad.managerName, squad.formation].filter(Boolean).join(" · ")}</span>}
                <button className="btn sm primary" onClick={importSquad}>Add to my squad</button>
              </div>
              <ul className="mini">
                {squad.players.map((p, i) => (
                  <li key={i} className="mini-row">
                    <Pos p={p.position as Position} />
                    <span className="grow"><b>{p.name}</b><small>{[p.overall ? `${p.overall} OVR` : "", p.playstyle, p.level && p.maxLevel ? `Lv ${p.level}/${p.maxLevel}` : "", p.cardType].filter(Boolean).join(" · ")}</small></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="stack">
          {!isNativeApp() && (
            <section className="panel">
              <div className="panel-h"><h3>Android app</h3><Icon name="phone" size={18} /></div>
              <div className="panel-b small">
                <p>The Android app captures stats screens by itself while you play, and fills your dashboard when you open it.</p>
                <Link className="btn sm" to="/settings#android"><Icon name="download" size={16} />Get the app</Link>
              </div>
            </section>
          )}
        <section className="panel">
          <div className="panel-h"><h3>How it works</h3></div>
          <div className="panel-b small">
            {mode === "match" ? (
              <ol className="steps">
                <li>Start your phone's <b>screen recorder</b>, then play the match.</li>
                <li>After full time open <b>Stats</b>, <b>Player ratings</b> and the <b>goal summary</b>. Stop recording.</li>
                <li>Upload the video. Set the radar box once (it is remembered), then <b>Scan recording</b>.</li>
                <li>Press <b>Analyze match</b>, check the numbers, then save. Heatmap and momentum appear under <b>Analysis</b>.</li>
              </ol>
            ) : (
              <ol className="steps">
                <li>Open <b>Game Plan</b>. Screenshot the pitch view, the manager card (it shows playstyle proficiency) and each page of your player list.</li>
                <li>Upload them here, up to {MAX_SHOTS}.</li>
                <li>Press <b>Analyze squad</b>. Formation, manager and each card's playstyle and level go to <b>My Squad</b>.</li>
              </ol>
            )}
            <p className="muted" style={{ marginTop: ".75rem" }}>
              Scanning can also catch menus or pause screens. Remove those before analyzing to save cost. The radar shows dots without names, so movement is tracked per team.
            </p>
          </div>
        </section>
        </aside>
      </div>
    </div>
  );
}

const CALIB_KEY = "efs.radarCalib";
const DEFAULT_CALIB: RadarCalib = {
  rect: DEFAULT_RECT, user: [70, 140, 255], opp: [240, 70, 70], tol: 70, attackRight: true, swapAtHalf: true,
};
function loadCalib(): RadarCalib {
  try {
    const c = JSON.parse(localStorage.getItem(CALIB_KEY) ?? "null");
    return c && c.rect ? { ...DEFAULT_CALIB, ...c } : DEFAULT_CALIB;
  } catch {
    return DEFAULT_CALIB;
  }
}

/**
 * One-time radar setup on a frame of the recording: scrub to gameplay, tap to
 * place the radar box, tap a dot to pick each team's colour. Found dots are
 * drawn live so the user can see it works before scanning.
 */
function RadarSetup({ video, calib, setCalib, disabled }: {
  video: HTMLVideoElement; calib: RadarCalib; setCalib: (c: RadarCalib) => void; disabled: boolean;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLCanvasElement | null>(null);
  const [time, setTime] = useState(() => Math.min(video.duration * 0.25, 120));
  const [pick, setPick] = useState<"user" | "opp" | null>(null);
  const [found, setFound] = useState<[number, number]>([0, 0]);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (disabled) return;
    let alive = true;
    void seek(video, time).then(() => {
      if (!alive || !video.videoWidth) return;
      frame.current = frameToCanvas(video);
      setRev((r) => r + 1);
    });
    return () => { alive = false; };
  }, [video, time, disabled]);

  useEffect(() => {
    const f = frame.current, c = view.current;
    if (!f || !c) return;
    const scale = Math.min(1, 720 / f.width);
    c.width = Math.round(f.width * scale);
    c.height = Math.round(f.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.drawImage(f, 0, 0, c.width, c.height);
    const r = calib.rect;
    const rx = r.x * c.width, ry = r.y * c.height, rw = r.w * c.width, rh = r.h * c.height;
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(0, 0, c.width, ry);
    ctx.fillRect(0, ry + rh, c.width, c.height - ry - rh);
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, c.width - rx - rw, rh);
    ctx.strokeStyle = "#ffd23f";
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);
    const img = readRect(f, f.width, f.height, r, document.createElement("canvas"));
    const u = findDots(img, calib.user, calib.tol), o = findDots(img, calib.opp, calib.tol);
    setFound([u.length, o.length]);
    for (const [dots, col] of [[u, "#ffffff"], [o, "#111111"]] as const) {
      ctx.strokeStyle = col;
      for (const d of dots) {
        ctx.beginPath();
        ctx.arc(rx + d.x * rw, ry + d.y * rh, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, [calib, rev]);

  function onTap(e: RPointerEvent<HTMLCanvasElement>) {
    const f = frame.current, c = view.current;
    if (!f || !c || disabled) return;
    const b = c.getBoundingClientRect();
    const fx = (e.clientX - b.left) / b.width, fy = (e.clientY - b.top) / b.height;
    if (pick) {
      const ctx = f.getContext("2d", { willReadFrequently: true })!;
      const px = Math.round(fx * f.width), py = Math.round(fy * f.height);
      const img = ctx.getImageData(Math.max(0, px - 3), Math.max(0, py - 3), 7, 7);
      const col: RGB = sampleColor(img, 3, 3, 1);
      setCalib({ ...calib, [pick]: col });
      setPick(null);
    } else {
      const { w, h } = calib.rect;
      setCalib({ ...calib, rect: { w, h, x: clamp(fx - w / 2, 0, 1 - w), y: clamp(fy - h / 2, 0, 1 - h) } });
    }
  }

  const setRect = (k: keyof RadarCalib["rect"], v: number) => {
    const r = { ...calib.rect, [k]: v };
    r.x = clamp(r.x, 0, 1 - r.w);
    r.y = clamp(r.y, 0, 1 - r.h);
    setCalib({ ...calib, rect: r });
  };
  const ok = isGameplay(Array(found[0]).fill(0), Array(found[1]).fill(0));

  return (
    <div className="radar-setup">
      <p className="muted small">
        {pick ? <b>Tap one {pick === "user" ? "of your players" : "opponent"} on the radar.</b>
          : <>Scrub to a moment of gameplay, then tap the radar to move the yellow box over it.</>}
      </p>
      <canvas ref={view} className={`radar-canvas ${pick ? "picking" : ""}`} onPointerDown={onTap}
        role="img" aria-label="Frame from your recording with the radar box" />
      <label className="field">Frame <span className="muted small">{Math.floor(time / 60)}:{String(Math.floor(time % 60)).padStart(2, "0")}</span>
        <input type="range" min={0} max={Math.max(1, video.duration - 0.1)} step={0.5} value={time} disabled={disabled}
          onChange={(e) => setTime(+e.target.value)} />
      </label>
      <div className="form-grid">
        <label className="field">Box width<input type="range" min={0.08} max={0.5} step={0.005} value={calib.rect.w} onChange={(e) => setRect("w", +e.target.value)} /></label>
        <label className="field">Box height<input type="range" min={0.06} max={0.4} step={0.005} value={calib.rect.h} onChange={(e) => setRect("h", +e.target.value)} /></label>
      </div>
      <div className="row wrap">
        <button className={`btn sm ${pick === "user" ? "primary" : ""}`} onClick={() => setPick(pick === "user" ? null : "user")}>
          <i className="swatch" style={{ background: toHex(calib.user) }} />My team colour
        </button>
        <button className={`btn sm ${pick === "opp" ? "primary" : ""}`} onClick={() => setPick(pick === "opp" ? null : "opp")}>
          <i className="swatch" style={{ background: toHex(calib.opp) }} />Opponent colour
        </button>
      </div>
      <label className="field">Colour tolerance
        <input type="range" min={20} max={140} step={5} value={calib.tol} onChange={(e) => setCalib({ ...calib, tol: +e.target.value })} />
      </label>
      <div className="row wrap">
        <div className="seg sm" role="group" aria-label="Your attacking direction in the first half">
          <button className={calib.attackRight ? "active" : ""} aria-pressed={calib.attackRight} onClick={() => setCalib({ ...calib, attackRight: true })}>1st half: attack →</button>
          <button className={!calib.attackRight ? "active" : ""} aria-pressed={!calib.attackRight} onClick={() => setCalib({ ...calib, attackRight: false })}>← attack</button>
        </div>
        <label className="toggle">
          <input type="checkbox" className="sr-only" checked={calib.swapAtHalf} onChange={(e) => setCalib({ ...calib, swapAtHalf: e.target.checked })} />
          <span className="switch" aria-hidden="true" />Switch ends at half time
        </label>
      </div>
      <p className={`small ${ok ? "ok-text" : "muted"}`} aria-live="polite">
        {ok ? "Radar found: " : "On this frame: "}{found[0]} of your players, {found[1]} opponents{ok ? "" : ". Aim for about 11 each."}
      </p>
    </div>
  );
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
