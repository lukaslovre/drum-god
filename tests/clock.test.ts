import { describe, expect, it } from "vitest";
import { StepClock } from "../src/audio/clock";
import { stepHits } from "../src/model/hits";
import { createKitPattern } from "../src/model/presets";
import { stepDuration, swingOffset, swungStepLength } from "../src/model/timing";

function collect(bpm: number, swing: number, seconds: number) {
  const clock = new StepClock(
    () => bpm,
    () => swing,
  );
  clock.start(0);
  const out = [];
  for (let now = 0; now < seconds; now += 0.025) out.push(...clock.pump(now));
  return out;
}

describe("StepClock", () => {
  it("emits evenly spaced 16ths at the right tempo", () => {
    const steps = collect(120, 0, 4);
    expect(stepDuration(120)).toBeCloseTo(0.125);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!.time - steps[i - 1]!.time).toBeCloseTo(0.125, 6);
    }
  });

  it("never emits the same step twice and wraps at 16", () => {
    const steps = collect(140, 0.3, 5);
    steps.forEach((s, i) => {
      expect(s.step).toBe(i % 16);
    });
    const times = steps.map((s) => s.time);
    expect(new Set(times).size).toBe(times.length);
  });

  it("swing delays only the off-16ths", () => {
    const straight = collect(100, 0, 2);
    const swung = collect(100, 0.6, 2);
    swung.forEach((s, i) => {
      const d = s.time - straight[i]!.time;
      if (s.step % 2 === 0) expect(d).toBeCloseTo(0, 6);
      else expect(d).toBeGreaterThan(0.02);
    });
  });

  it("stays ahead of the audio clock (lookahead)", () => {
    const clock = new StepClock(
      () => 120,
      () => 0,
    );
    clock.start(0);
    const first = clock.pump(0);
    expect(first.length).toBeGreaterThan(0);
    for (const s of first) expect(s.time).toBeGreaterThanOrEqual(0);
  });
});

describe("rolls with swing", () => {
  it("a roll on a swung off-step ends before the next step starts", () => {
    const bpm = 90;
    const swing = 0.5;
    const track = {
      ...createKitPattern("boombap").tracks[4]!,
      steps: Array(16).fill(1),
      rolls: Array(16).fill(4),
    };
    for (const step of [1, 2]) {
      const start = step * stepDuration(bpm) + swingOffset(step, bpm, swing);
      const next = (step + 1) * stepDuration(bpm) + swingOffset(step + 1, bpm, swing);
      const hits = stepHits(track, step, swungStepLength(step, bpm, swing));
      const last = start + hits.at(-1)!.offset;
      const gap = next - last;
      // Every sub-hit gets the same share of the step it really has.
      expect(gap).toBeCloseTo(hits[1]!.offset, 6);
    }
  });
});

describe("live notes snap to the beat", () => {
  // At 120 BPM a 16th is 0.125 s. Started at 1, step 0 sounds at 1.05 and step 1 at 1.175.
  const clock = () => {
    const c = new StepClock(
      () => 120,
      () => 0,
    );
    c.start(1);
    c.pump(1);
    return c;
  };

  it("just after a step: plays at once", () => {
    expect(clock().snap(1.07, 1.1)).toBe(1.1);
  });

  it("late in a step: waits for the next one", () => {
    expect(clock().snap(1.14, 1.14)).toBeCloseTo(1.175, 6);
  });
});
