import { describe, expect, it } from "vitest";
import {
  clearPattern,
  countHits,
  cycleVelocity,
  mutatePattern,
  randomizePattern,
  STEP_COUNT,
  toggleStep,
  VEL_ACCENT,
  VEL_NORMAL,
} from "../src/model/pattern";
import { createKitPattern } from "../src/model/presets";
import { createRng } from "../src/model/rng";

const base = () => createKitPattern("boombap");

describe("pattern editing", () => {
  it("toggle turns a step on and back off", () => {
    const p = clearPattern(base());
    const on = toggleStep(p, 0, 3);
    expect(on.tracks[0]!.steps[3]).toBe(VEL_NORMAL);
    expect(toggleStep(on, 0, 3).tracks[0]!.steps[3]).toBe(0);
  });

  it("editing never mutates the original", () => {
    const p = base();
    const snapshot = JSON.stringify(p);
    toggleStep(p, 1, 1);
    cycleVelocity(p, 2, 2);
    mutatePattern(p, createRng(1));
    expect(JSON.stringify(p)).toBe(snapshot);
  });

  it("cycleVelocity goes off -> accent and keeps the step on afterwards", () => {
    let p = clearPattern(base());
    p = cycleVelocity(p, 0, 0);
    expect(p.tracks[0]!.steps[0]).toBe(VEL_ACCENT);
    for (let i = 0; i < 6; i++) {
      p = cycleVelocity(p, 0, 0);
      expect(p.tracks[0]!.steps[0]).toBeGreaterThan(0);
    }
  });
});

describe("random and mutate", () => {
  it("is deterministic for a seed", () => {
    expect(randomizePattern(base(), createRng(42))).toEqual(randomizePattern(base(), createRng(42)));
  });

  it("random beats are musical: kick almost always on 1, snare/clap backbeat dominates", () => {
    let kickOnOne = 0,
      backbeat = 0,
      offbeat = 0;
    for (let seed = 0; seed < 200; seed++) {
      const p = randomizePattern(base(), createRng(seed));
      const kick = p.tracks.find((t) => t.role === "kick")!;
      const snare = p.tracks.find((t) => t.role === "snare")!;
      if (kick.steps[0]! > 0) kickOnOne++;
      backbeat += Number(snare.steps[4]! > 0) + Number(snare.steps[12]! > 0);
      offbeat += Number(snare.steps[2]! > 0) + Number(snare.steps[10]! > 0);
    }
    expect(kickOnOne).toBeGreaterThan(170);
    expect(backbeat).toBeGreaterThan(offbeat * 8);
  });

  it("every track keeps 16 steps with velocities in range", () => {
    for (let seed = 0; seed < 50; seed++) {
      const p = mutatePattern(randomizePattern(base(), createRng(seed)), createRng(seed + 1), 1);
      for (const t of p.tracks) {
        expect(t.steps).toHaveLength(STEP_COUNT);
        for (const v of t.steps) expect(v >= 0 && v <= 1).toBe(true);
      }
    }
  });

  it("mutate is a small change, not a new beat", () => {
    for (let seed = 0; seed < 50; seed++) {
      const p = randomizePattern(base(), createRng(seed));
      const m = mutatePattern(p, createRng(seed + 99), 0.5);
      let diff = 0;
      p.tracks.forEach((t, i) => {
        t.steps.forEach((v, s) => {
          diff += Number(v !== m.tracks[i]!.steps[s]);
        });
      });
      expect(diff).toBeLessThanOrEqual(4);
    }
  });

  it("random never produces an empty beat", () => {
    for (let seed = 0; seed < 200; seed++) {
      const p = randomizePattern(base(), createRng(seed));
      expect(p.tracks.reduce((n, t) => n + countHits(t), 0)).toBeGreaterThan(4);
    }
  });
});
