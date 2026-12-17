import { describe, expect, it } from "vitest";
import { groupFrames } from "./frames";

describe("groupFrames", () => {
  it("splits frames into matches by time gap", () => {
    const m = 60_000;
    const frames = [0, 1, 2, 30, 31, 90].map((t) => ({ time: t * m }));
    expect(groupFrames(frames).map((g) => g.length)).toEqual([3, 2, 1]);
  });
  it("returns no groups for no frames", () => {
    expect(groupFrames([])).toEqual([]);
  });
});
