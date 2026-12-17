import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { draftFromExtraction } from "../lib/buildMatch";
import { actions, allPlayers, getState, uid, useStore } from "../lib/store";
import { extractMatch, extractSquad, toImageInput, type ImageInput, type SquadExtraction } from "../lib/vision";
import type { Position } from "../lib/types";

type Mode = "match" | "squad";
interface Shot { id: string; img: ImageInput }

const MAX_SHOTS = 8;

export default function Capture() {
  const { apiKey, profile } = useStore();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("match");
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [squad, setSquad] = useState<SquadExtraction | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canShare = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [stream]);

  const addShot = (img: ImageInput) =>
    setShots((s) => (s.length >= MAX_SHOTS ? s : [...s, { id: uid("shot"), img }]));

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
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    addShot(await toImageInput(c));
  }

  async function onFiles(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files).slice(0, MAX_SHOTS - shots.length)) {
      if (f.type.startsWith("image/")) addShot(await toImageInput(f));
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
      <h1>Capture</h1>
      <div className="seg">
        <button className={mode === "match" ? "active" : ""} onClick={() => setMode("match")}>Match stats</button>
        <button className={mode === "squad" ? "active" : ""} onClick={() => setMode("squad")}>My squad / account</button>
      </div>

      <section className="card how">
        {mode === "match" ? (
          <ol>
            <li>Finish a match in eFootball.</li>
            <li>Capture the <b>post-match Stats</b> screen, the <b>Player Ratings</b> screen and the <b>goal summary</b>.</li>
            <li>Press <b>Analyze</b>. Check the numbers, then save.</li>
          </ol>
        ) : (
          <ol>
            <li>Open <b>Game Plan</b> or your <b>player list</b> in eFootball.</li>
            <li>Capture each page of the squad (scroll the list between captures).</li>
            <li>Press <b>Analyze</b> to import the players into your squad.</li>
          </ol>
        )}
        {!apiKey && (
          <p className="warn">Reading screenshots needs your Anthropic API key. <Link to="/settings">Add it in Settings</Link>, or <Link to="/match/new">enter a match by hand</Link>.</p>
        )}
      </section>

      <div className="grid2">
        <section className="card">
          <h3>Live screen (PC)</h3>
          <p className="muted small">Share the eFootball window. Press <b>Grab frame</b> when a stats screen is showing.</p>
          {canShare ? (
            stream ? (
              <>
                <video ref={videoRef} autoPlay muted playsInline className="preview" />
                <div className="row">
                  <button className="btn primary" onClick={grabFrame} disabled={shots.length >= MAX_SHOTS}>Grab frame</button>
                  <button className="btn" onClick={() => setStream(null)}>Stop sharing</button>
                </div>
              </>
            ) : (
              <button className="btn primary" onClick={startShare}>Start screen share</button>
            )
          ) : (
            <p className="muted small">Screen sharing is not supported in this browser (most phones). Upload screenshots instead.</p>
          )}
        </section>

        <section className="card">
          <h3>Upload screenshots (mobile / console)</h3>
          <p className="muted small">Take screenshots on your phone or console and upload them here.</p>
          <label className="btn drop">
            Choose images
            <input type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
          </label>
        </section>
      </div>

      {shots.length > 0 && (
        <section className="card">
          <div className="row-between">
            <h3>{shots.length} / {MAX_SHOTS} captures</h3>
            <button className="btn" onClick={() => setShots([])}>Clear</button>
          </div>
          <div className="thumbs">
            {shots.map((s) => (
              <figure key={s.id}>
                <img src={`data:${s.img.mediaType};base64,${s.img.data}`} alt="capture" />
                <button aria-label="Remove" onClick={() => setShots((x) => x.filter((y) => y.id !== s.id))}>×</button>
              </figure>
            ))}
          </div>
          <button className="btn primary wide" onClick={analyze} disabled={busy || !apiKey}>
            {busy ? "Reading screen…" : mode === "match" ? "Analyze match" : "Analyze squad"}
          </button>
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      {squad && (
        <section className="card">
          <h3>Found {squad.players.length} players{squad.teamName ? ` · ${squad.teamName}` : ""}</h3>
          <ul className="plist">
            {squad.players.map((p, i) => (
              <li key={i}><span className="pos">{p.position}</span>{p.name}<small className="muted">{p.overall ?? "–"} {p.cardType ?? ""}</small></li>
            ))}
          </ul>
          <button className="btn primary" onClick={importSquad}>Add to my squad</button>
        </section>
      )}
    </div>
  );
}
