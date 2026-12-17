import { describe, expect, it } from "vitest";
import { SIG_H, SIG_W, StillDetector, diff } from "./autoGrab";

const frame = (v: number, noise = 0) => {
  const a = new Uint8Array(SIG_W * SIG_H);
  for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(255, v + (noise ? ((i * 7919) % (noise * 2)) - noise : 0)));
  return a;
};
const random = (seed: number) => {
  const a = new Uint8Array(SIG_W * SIG_H);
  let x = seed;
  for (let i = 0; i < a.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; a[i] = x % 256; }
  return a;
};

/** Feed frames 500ms apart; return the indexes that were grabbed. */
function run(frames: Uint8Array[]) {
  const d = new StillDetector();
  return frames.flatMap((f, i) => (d.push(f, i * 500) ? [i] : []));
}

describe("StillDetector", () => {
  it("grabs once a still screen holds after motion", () => {
    const gameplay = [random(1), random(2), random(3), random(4)];
    const stats = frame(120);
    expect(run([...gameplay, stats, stats, stats, stats, stats])).toEqual([7]);
  });

  it("does not grab during constant motion", () => {
    expect(run(Array.from({ length: 20 }, (_, i) => random(i + 1)))).toEqual([]);
  });

  it("does not grab the same page twice", () => {
    const stats = frame(120);
    const grabs = run([random(1), stats, stats, stats, stats, stats, stats, stats, stats, stats]);
    expect(grabs).toHaveLength(1);
  });

  it("grabs each new page of a multi-page stats screen", () => {
    const p1 = frame(60), p2 = frame(180);
    const seq = [random(1), p1, p1, p1, p1, random(2), p2, p2, p2, p2];
    expect(run(seq)).toEqual([4, 9]);
  });

  it("tolerates small flicker as still", () => {
    expect(diff(frame(100, 2), frame(100))).toBeLessThan(0.012);
  });
});
