import { describe, expect, it } from "vitest";
import { StepClock } from "../src/audio/clock";
import { KITS } from "../src/audio/kits";
import { FILL_START, isFillBar, makeFill } from "../src/model/fill";
import { createKitPattern } from "../src/model/presets";
import { createRng } from "../src/model/rng";

describe("fills", () => {
  for (const kit of KITS) {
    it(`${kit.id}: only the last beat changes, and it always changes`, () => {
      const p = createKitPattern(kit.id);
      for (let seed = 0; seed < 50; seed++) {
        const f = makeFill(p, createRng(seed));
        let changed = false;
        p.tracks.forEach((t, ti) => {
          const ft = f.tracks[ti]!;
          for (let s = 0; s < FILL_START; s++) {
            expect(ft.steps[s]).toBe(t.steps[s]);
            expect(ft.rolls[s]).toBe(t.rolls[s]);
          }
          for (let s = FILL_START; s < 16; s++) {
            if (ft.steps[s] !== t.steps[s] || ft.rolls[s] !== t.rolls[s] || ft.notes[s] !== t.notes[s])
              changed = true;
          }
        });
        expect(changed).toBe(true);
      }
    });
  }

  it("leaves muted rows alone", () => {
    const p = createKitPattern("trap");
    const muted = { ...p, tracks: p.tracks.map((t) => ({ ...t, muted: true })) };
    expect(makeFill(muted, createRng(1)).tracks).toEqual(muted.tracks);
  });

  it("the last bar of each group is the fill bar", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((b) => isFillBar(b, 4))).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      true,
    ]);
    expect(isFillBar(3, 0)).toBe(false);
    expect(isFillBar(1, 2)).toBe(true);
  });

  it("the clock counts bars", () => {
    const clock = new StepClock(
      () => 120,
      () => 0,
    );
    clock.start(0);
    const steps = [];
    for (let now = 0; now < 4.1; now += 0.025) steps.push(...clock.pump(now));
    // 120 BPM: one bar = 2 s, so steps 16-31 are bar 1.
    expect(steps[15]!.bar).toBe(0);
    expect(steps[16]!.bar).toBe(1);
    expect(steps[16]!.step).toBe(0);
  });
});
