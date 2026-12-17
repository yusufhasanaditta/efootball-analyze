import { describe, expect, it } from "vitest";
import { MovementTracker, findDots, isGameplay, pressure, type Dot, type RGB } from "./radar";
import { HEAT_COLS } from "./types";

function img(w: number, h: number, paint: (x: number, y: number) => RGB | null): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = paint(x, y) ?? [20, 60, 20];
    data.set([...c, 255], (y * w + x) * 4);
  }
  return { width: w, height: h, data, colorSpace: "srgb" } as ImageData;
}

const BLUE: RGB = [40, 90, 240];
const RED: RGB = [230, 50, 40];

describe("findDots", () => {
  it("finds separate blobs of the team colour and ignores other colours", () => {
    const blobs = [[10, 10], [40, 20], [70, 30]];
    const im = img(100, 50, (x, y) => {
      if (blobs.some(([bx, by]) => Math.abs(x - bx) <= 1 && Math.abs(y - by) <= 1)) return BLUE;
      if (Math.abs(x - 90) <= 1 && Math.abs(y - 40) <= 1) return RED;
      return null;
    });
    const dots = findDots(im, BLUE, 50);
    expect(dots).toHaveLength(3);
    expect(dots[0].x).toBeCloseTo(10.5 / 100, 2);
    expect(findDots(im, RED, 50)).toHaveLength(1);
  });

  it("drops single-pixel noise and huge areas", () => {
    const im = img(60, 60, (x, y) => (x === 5 && y === 5 ? BLUE : y > 30 ? BLUE : null));
    expect(findDots(im, BLUE, 30)).toHaveLength(0);
  });
});

const line = (n: number, x: number): Dot[] => Array.from({ length: n }, (_, i) => ({ x, y: (i + 0.5) / n }));

describe("MovementTracker", () => {
  it("ignores frames that are not gameplay", () => {
    expect(isGameplay(line(2, 0.5), line(11, 0.5))).toBe(false);
    const t = new MovementTracker({ attackRight: true, swapAtHalf: false });
    for (let i = 0; i < 10; i++) t.push(i, line(1, 0.5), line(11, 0.5));
    expect(t.result()).toBeNull();
  });

  it("builds heat, thirds and a timeline in the user's attacking direction", () => {
    const t = new MovementTracker({ attackRight: false, swapAtHalf: false });
    // Radar x 0.02 while attacking left = deep in the opponent's half.
    for (let i = 0; i < 20; i++) t.push(i, line(11, 0.02), line(11, 0.2));
    const m = t.result()!;
    expect(m.samples).toBe(20);
    expect(m.thirds[2]).toBe(1);
    expect(m.heat.user.reduce((a, b) => a + b, 0)).toBe(220);
    for (let i = 0; i < m.heat.user.length; i++) if (m.heat.user[i]) expect(i % HEAT_COLS).toBe(HEAT_COLS - 1);
    expect(pressure(m.timeline[0])).toBeGreaterThan(0.9);
  });

  it("flips direction at half time", () => {
    const t = new MovementTracker({ attackRight: true, swapAtHalf: true });
    for (let i = 0; i < 10; i++) t.push(i, line(11, 0.8), line(11, 0.8));
    for (let i = 10; i < 20; i++) t.push(i, line(11, 0.2), line(11, 0.2));
    const m = t.result()!;
    expect(m.thirds[2]).toBe(1);
    expect(m.timeline.every((p) => pressure(p) > 0)).toBe(true);
  });
});
