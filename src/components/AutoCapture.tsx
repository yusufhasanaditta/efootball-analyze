import { Link } from "react-router-dom";
import { useNativeCapture } from "../lib/native";
import { useStore } from "../lib/store";
import { Icon } from "./icons";

/**
 * Android app only: start or stop background capture, and see what it kept.
 * Opening the dashboard reads kept frames into matches when an API key is set.
 */
export function AutoCaptureCard() {
  const { apiKey } = useStore();
  const cap = useNativeCapture(apiKey);
  if (!cap.native || !cap.status) return null;
  const { running, pending, blackFrames } = cap.status;

  return (
    <section className={`panel autocap${running ? " live" : ""}`} aria-live="polite">
      <div className="autocap-main">
        <span className="autocap-dot" aria-hidden="true" />
        <div className="grow">
          <b>{running ? "Watching for stats screens" : "Auto-capture is off"}</b>
          <p className="muted small">
            {running
              ? "Switch to eFootball and play. At full time open Stats and Player ratings; each page is kept when it settles."
              : "Start it before you play. eFScore keeps the stats screens in the background, then reads them here."}
          </p>
        </div>
        {running
          ? <button className="btn" onClick={cap.stop}><Icon name="close" size={16} />Stop</button>
          : <button className="btn primary" onClick={cap.start}><Icon name="record" size={16} />Start capture</button>}
      </div>
      {(pending > 0 || cap.result || blackFrames > 3) && (
        <div className="autocap-foot small">
          {cap.busy ? <span>Reading {pending} kept {pending === 1 ? "screen" : "screens"}…</span>
            : pending > 0 ? (
              apiKey ? (
                <>
                  <span>{pending} {pending === 1 ? "screen" : "screens"} waiting</span>
                  <span className="row">
                    <button className="btn sm primary" onClick={cap.runImport}>Read now</button>
                    <button className="btn sm ghost" onClick={cap.discard}>Discard</button>
                  </span>
                </>
              ) : (
                <span>{pending} {pending === 1 ? "screen" : "screens"} waiting. <Link to="/settings">Add your API key</Link> to read them.</span>
              )
            ) : null}
          {cap.result && !cap.busy && (
            <span className={cap.result.error ? "error" : ""}>
              {cap.result.error
                ? `Could not read the screens: ${cap.result.error}`
                : `${cap.result.saved} ${cap.result.saved === 1 ? "match" : "matches"} added${cap.result.skipped ? `, ${cap.result.skipped} skipped (no score found)` : ""}.`}
            </span>
          )}
          {blackFrames > 3 && <span className="muted">Some frames came out black. The game may block screen capture on this phone; use the screen recorder instead.</span>}
        </div>
      )}
    </section>
  );
}
