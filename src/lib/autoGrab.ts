/**
 * Auto-grab for screen share. Gameplay is constant motion; eFootball's
 * post-match screens (stats, player ratings, summary) are still. So: grab a
 * frame when the picture settles after motion, and only if it differs from
 * the last grab (each stats page is captured once). Runs locally, no API calls.
 */
export const SIG_W = 48;
export const SIG_H = 27;

/** Tiny grayscale thumbnail used to compare frames cheaply. */
export function signature(src: CanvasImageSource, canvas: HTMLCanvasElement): Uint8Array {
  canvas.width = SIG_W;
  canvas.height = SIG_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, SIG_W, SIG_H);
  const px = ctx.getImageData(0, 0, SIG_W, SIG_H).data;
  const out = new Uint8Array(SIG_W * SIG_H);
  for (let i = 0; i < out.length; i++) {
    out[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
  }
  return out;
}

/** Mean absolute difference, 0 (identical) to 1 (inverted). */
export function diff(a: Uint8Array, b: Uint8Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / (a.length * 255);
}

export interface StillOptions {
  /** Below this frame-to-frame change the screen counts as still. */
  stillThreshold: number;
  /** Above this the screen counts as moving (gameplay, transitions). */
  motionThreshold: number;
  /** How long it must stay still before grabbing. */
  stillMs: number;
  /** Minimum difference from the last grab, so the same page isn't grabbed twice. */
  minChangeFromLast: number;
}

export const DEFAULT_STILL: StillOptions = {
  stillThreshold: 0.012,
  motionThreshold: 0.035,
  stillMs: 1500,
  minChangeFromLast: 0.06,
};

export class StillDetector {
  private prev: Uint8Array | null = null;
  private lastGrab: Uint8Array | null = null;
  private stillSince = 0;
  private sawMotion = true; // grab the first still screen after sharing starts
  constructor(private opts: StillOptions = DEFAULT_STILL) {}

  /** Feed one frame signature at time t (ms). Returns true when this frame should be grabbed. */
  push(sig: Uint8Array, t: number): boolean {
    const prev = this.prev;
    this.prev = sig;
    if (!prev) {
      this.stillSince = t;
      return false;
    }
    const d = diff(prev, sig);
    if (d > this.opts.motionThreshold) this.sawMotion = true;
    if (d > this.opts.stillThreshold) {
      this.stillSince = t;
      return false;
    }
    if (!this.sawMotion || t - this.stillSince < this.opts.stillMs) return false;
    if (this.lastGrab && diff(this.lastGrab, sig) < this.opts.minChangeFromLast) {
      this.sawMotion = false; // same page as last grab: wait for the next change
      return false;
    }
    this.lastGrab = sig;
    this.sawMotion = false;
    return true;
  }
}
