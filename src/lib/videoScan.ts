/**
 * Scan a phone screen recording (MP4/MOV/WebM) frame by frame:
 *  - still screens after motion (stats, ratings, summary) are kept for the AI reader;
 *  - if the radar is calibrated, its dots are read for team movement.
 * Everything runs in the browser by seeking a hidden <video>; nothing is uploaded.
 */
import { StillDetector, signature } from "./autoGrab";
import { MovementTracker, findDots, isGameplay, readRect, type RadarCalib } from "./radar";
import type { Movement } from "./types";

export function loadVideo(file: Blob): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onloadedmetadata = () => {
      v.onloadedmetadata = null;
      if (Number.isFinite(v.duration)) return resolve(v);
      // WebM from some recorders reports Infinity until you seek past the end.
      const done = () => { v.removeEventListener("durationchange", done); v.currentTime = 0; resolve(v); };
      v.addEventListener("durationchange", done);
      v.currentTime = 1e101;
    };
    v.onerror = () => reject(new Error("This video format can't be read by the browser. Try MP4."));
    v.src = URL.createObjectURL(file);
  });
}

export const releaseVideo = (v: HTMLVideoElement) => {
  URL.revokeObjectURL(v.src);
  v.removeAttribute("src");
  v.load();
};

export function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => { v.removeEventListener("seeked", done); clearTimeout(timer); resolve(); };
    const timer = setTimeout(done, 3000); // some phones never fire "seeked" for the last frame
    v.addEventListener("seeked", done);
    v.currentTime = Math.min(t, Math.max(0, v.duration - 0.05));
  });
}

export function frameToCanvas(v: HTMLVideoElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext("2d")!.drawImage(v, 0, 0);
  return c;
}

export interface ScanOptions {
  calib?: RadarCalib | null;
  /** Called with 0–1. */
  onProgress?: (p: number) => void;
  /** Called for each still screen found. Return false to stop collecting screens. */
  onScreen?: (frame: HTMLCanvasElement, t: number) => Promise<boolean> | boolean;
  signal?: AbortSignal;
}

export async function scanVideo(v: HTMLVideoElement, o: ScanOptions): Promise<Movement | null> {
  const dur = v.duration;
  if (!Number.isFinite(dur) || dur <= 0) throw new Error("Could not read the video length.");
  // ~2 frames a second, capped so a long recording still finishes in a few minutes.
  const step = Math.max(0.5, dur / 1800);
  const det = new StillDetector();
  const tracker = o.calib ? new MovementTracker(o.calib) : null;
  const sig = document.createElement("canvas");
  const radar = document.createElement("canvas");
  let wantScreens = !!o.onScreen;
  for (let t = 0; t < dur; t += step) {
    if (o.signal?.aborted) break;
    await seek(v, t);
    if (!v.videoWidth) continue;
    let gameplay = false;
    if (tracker && o.calib) {
      const img = readRect(v, v.videoWidth, v.videoHeight, o.calib.rect, radar);
      const user = findDots(img, o.calib.user, o.calib.tol), opp = findDots(img, o.calib.opp, o.calib.tol);
      gameplay = isGameplay(user, opp);
      tracker.push(t, user, opp);
    }
    // Feed every frame to the detector, but never keep one with the radar on it: that is gameplay, not a stats page.
    if (wantScreens && det.push(signature(v, sig), t * 1000) && !gameplay) {
      wantScreens = (await o.onScreen!(frameToCanvas(v), t)) !== false;
    }
    o.onProgress?.(Math.min(1, t / dur));
  }
  o.onProgress?.(1);
  return tracker?.result() ?? null;
}
