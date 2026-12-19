import { describe, expect, it } from "vitest";
import { clearPattern, nextRoll, setStep, VEL_NORMAL } from "../src/model/pattern";
import { createKitPattern } from "../src/model/presets";

const base = () => createKitPattern("boombap");

describe("pattern editing", () => {
  it("setStep turns a step on and back off, and off clears its roll", () => {
    const p = clearPattern(base());
    const on = { ...setStep(p, 0, 3, VEL_NORMAL) };
    on.tracks[0] = { ...on.tracks[0]!, rolls: on.tracks[0]!.rolls.map((r, i) => (i === 3 ? 3 : r)) };
    const off = setStep(on, 0, 3, 0);
    expect(on.tracks[0]!.steps[3]).toBe(VEL_NORMAL);
    expect(off.tracks[0]!.steps[3]).toBe(0);
    expect(off.tracks[0]!.rolls[3]).toBe(1);
  });

  it("editing never mutates the original", () => {
    const p = base();
    const snapshot = JSON.stringify(p);
    setStep(p, 1, 1, 1);
    clearPattern(p);
    expect(JSON.stringify(p)).toBe(snapshot);
  });

  it("rolls cycle 1 -> 2 -> 3 -> 4 -> 1", () => {
    expect([1, 2, 3, 4].map(nextRoll)).toEqual([2, 3, 4, 1]);
  });
});
