/**
 * Team movement from eFootball's radar (the mini-map during gameplay).
 * The radar shows every player as a coloured dot. We read the dots in each
 * sampled frame of a screen recording, then build heatmaps, a momentum line
 * and territory split. Runs locally; no API calls.
 *
 * Limits: dots carry no names, so movement is per team, not per player.
 */
import { HEAT_COLS, HEAT_ROWS, type Movement } from "./types";

export type RGB = [number, number, number];
export interface Rect { x: number; y: number; w: number; h: number } // fractions of the frame
export interface Dot { x: number; y: number } // 0–1 inside the radar rect

export interface RadarCalib {
  rect: Rect;
  user: RGB;
  opp: RGB;
  /** RGB distance that still counts as the team colour. */
  tol: number;
  /** In the first half, does the user's team attack to the right of the radar? */
  attackRight: boolean;
  /** Teams change ends at half time. */
  swapAtHalf: boolean;
}

/** Bottom-centre, where eFootball mobile draws the radar by default. Users adjust it. */
export const DEFAULT_RECT: Rect = { x: 0.39, y: 0.8, w: 0.22, h: 0.17 };

export const colorDist = (a: RGB, b: RGB) =>
  Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

export const toHex = (c: RGB) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Average colour of a small square around (px, py). */
export function sampleColor(img: ImageData, px: number, py: number, r = 2): RGB {
  let n = 0;
  const s: RGB = [0, 0, 0];
  for (let y = Math.max(0, py - r); y <= Math.min(img.height - 1, py + r); y++) {
    for (let x = Math.max(0, px - r); x <= Math.min(img.width - 1, px + r); x++) {
      const i = (y * img.width + x) * 4;
      s[0] += img.data[i]; s[1] += img.data[i + 1]; s[2] += img.data[i + 2];
      n++;
    }
  }
  return n ? [s[0] / n, s[1] / n, s[2] / n] : s;
}

/**
 * Find blobs of `color` in an image of the radar region. Returns centroids
 * normalised to 0–1. Blobs that are too small (noise) or too big (UI, logos)
 * are dropped.
 */
export function findDots(img: ImageData, color: RGB, tol: number): Dot[] {
  const { width: W, height: H, data } = img;
  const mask = new Uint8Array(W * H);
  const tol2 = tol * tol;
  for (let i = 0; i < W * H; i++) {
    const d2 = (data[i * 4] - color[0]) ** 2 + (data[i * 4 + 1] - color[1]) ** 2 + (data[i * 4 + 2] - color[2]) ** 2;
    if (d2 <= tol2) mask[i] = 1;
  }
  const minArea = 2;
  const maxArea = Math.max(12, (W * H) / 60);
  const dots: Dot[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (mask[start] !== 1) continue;
    mask[start] = 2;
    stack.push(start);
    let n = 0, sx = 0, sy = 0;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % W, y = (i / W) | 0;
      n++; sx += x; sy += y;
      if (x > 0 && mask[i - 1] === 1) { mask[i - 1] = 2; stack.push(i - 1); }
      if (x < W - 1 && mask[i + 1] === 1) { mask[i + 1] = 2; stack.push(i + 1); }
      if (y > 0 && mask[i - W] === 1) { mask[i - W] = 2; stack.push(i - W); }
      if (y < H - 1 && mask[i + W] === 1) { mask[i + W] = 2; stack.push(i + W); }
    }
    if (n >= minArea && n <= maxArea) dots.push({ x: (sx / n + 0.5) / W, y: (sy / n + 0.5) / H });
  }
  return dots;
}

/** A frame counts as gameplay when both teams show a plausible number of dots. */
export const isGameplay = (user: Dot[], opp: Dot[]) =>
  user.length >= 4 && user.length <= 13 && opp.length >= 4 && opp.length <= 13;

interface Sample { t: number; user: Dot[]; opp: Dot[] }

export class MovementTracker {
  private samples: Sample[] = [];
  constructor(private calib: Pick<RadarCalib, "attackRight" | "swapAtHalf">) {}

  get count() { return this.samples.length; }

  /** Feed the dots found at time t (seconds). Non-gameplay frames are ignored. */
  push(t: number, user: Dot[], opp: Dot[]) {
    if (isGameplay(user, opp)) this.samples.push({ t, user, opp });
  }

  result(slices = 30): Movement | null {
    const s = this.samples;
    if (s.length < 5) return null;
    // Half time ≈ middle of the gameplay frames (menus and replays are already filtered out).
    const half = s[Math.floor(s.length / 2)].t;
    const toUser = (d: Dot, t: number): Dot => {
      let right = this.calib.attackRight;
      if (this.calib.swapAtHalf && t >= half) right = !right;
      return right ? d : { x: 1 - d.x, y: 1 - d.y };
    };
    const cells = HEAT_COLS * HEAT_ROWS;
    const heat = { user: new Array<number>(cells).fill(0), opp: new Array<number>(cells).fill(0) };
    const cell = (d: Dot) =>
      Math.min(HEAT_ROWS - 1, Math.floor(d.y * HEAT_ROWS)) * HEAT_COLS + Math.min(HEAT_COLS - 1, Math.floor(d.x * HEAT_COLS));
    const thirds: [number, number, number] = [0, 0, 0];
    let userDots = 0;
    const t0 = s[0].t, t1 = s[s.length - 1].t;
    const span = Math.max(1e-6, t1 - t0);
    const n = Math.max(1, Math.min(slices, s.length));
    const acc = Array.from({ length: n }, () => ({ u: 0, nu: 0, o: 0, no: 0 }));
    for (const smp of s) {
      const k = Math.min(n - 1, Math.floor(((smp.t - t0) / span) * n));
      for (const raw of smp.user) {
        const d = toUser(raw, smp.t);
        heat.user[cell(d)]++;
        thirds[d.x < 1 / 3 ? 0 : d.x < 2 / 3 ? 1 : 2]++;
        userDots++;
        acc[k].u += d.x; acc[k].nu++;
      }
      for (const raw of smp.opp) {
        const d = toUser(raw, smp.t);
        heat.opp[cell(d)]++;
        acc[k].o += d.x; acc[k].no++;
      }
    }
    const timeline = acc
      .map((a, i) => ({ t: i / n, userX: a.nu ? a.u / a.nu : NaN, oppX: a.no ? a.o / a.no : NaN }))
      .filter((p) => !Number.isNaN(p.userX) && !Number.isNaN(p.oppX))
      .map((p) => ({ t: +p.t.toFixed(3), userX: +p.userX.toFixed(3), oppX: +p.oppX.toFixed(3) }));
    return {
      samples: s.length,
      seconds: Math.round(span),
      heat,
      timeline,
      thirds: thirds.map((v) => +(userDots ? v / userDots : 0).toFixed(3)) as [number, number, number],
    };
  }
}

/** Pressure for one time slice, −1 (pinned back) to +1 (camped in their half). */
export const pressure = (p: { userX: number; oppX: number }) =>
  Math.max(-1, Math.min(1, ((p.userX + p.oppX) / 2 - 0.5) * 4));

/** Draw the radar region of `src` into `out` (downscaled) and return its pixels. */
export function readRect(src: CanvasImageSource, sw: number, sh: number, rect: Rect, out: HTMLCanvasElement, maxW = 260): ImageData {
  const rw = Math.max(1, rect.w * sw), rh = Math.max(1, rect.h * sh);
  const scale = Math.min(1, maxW / rw);
  out.width = Math.max(1, Math.round(rw * scale));
  out.height = Math.max(1, Math.round(rh * scale));
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, rect.x * sw, rect.y * sh, rw, rh, 0, 0, out.width, out.height);
  return ctx.getImageData(0, 0, out.width, out.height);
}
