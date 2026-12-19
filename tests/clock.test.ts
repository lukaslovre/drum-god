import { describe, expect, it } from "vitest";
import { StepClock } from "../src/audio/clock";
import { stepDuration } from "../src/model/timing";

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
