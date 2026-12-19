import { describe, expect, it } from "vitest";
import { stepHits } from "../src/model/hits";
import { randomizePattern, SCALE, setRoll, setStep } from "../src/model/pattern";
import { createKitPattern } from "../src/model/presets";
import { createRng } from "../src/model/rng";
import { parseSavedState } from "../src/state";

describe("rolls and notes", () => {
  const trap = () => createKitPattern("trap");
  const hatIndex = trap().tracks.findIndex((t) => t.role === "traphat");

  it("a roll splits the step into equal hits", () => {
    const p = setRoll(setStep(trap(), hatIndex, 3, 1), hatIndex, 3, 4);
    const hits = stepHits(p.tracks[hatIndex]!, 3, 0.1);
    [0, 0.025, 0.05, 0.075].forEach((o, i) => {
      expect(hits[i]!.offset).toBeCloseTo(o, 9);
    });
  });

  it("turning a step off clears its roll", () => {
    const p = setStep(setRoll(setStep(trap(), hatIndex, 3, 1), hatIndex, 3, 3), hatIndex, 3, 0);
    expect(p.tracks[hatIndex]!.rolls[3]).toBe(1);
  });

  it("random trap beats: half-time snare, hat rolls appear, 808 notes stay in the scale", () => {
    let snareOn3 = 0;
    let snareOn2 = 0;
    let rolls = 0;
    for (let seed = 0; seed < 100; seed++) {
      const p = randomizePattern(trap(), createRng(seed));
      const snare = p.tracks.find((t) => t.role === "trapsnare")!;
      snareOn3 += Number(snare.steps[8]! > 0);
      snareOn2 += Number(snare.steps[4]! > 0);
      rolls += p.tracks[hatIndex]!.rolls.filter((r) => r > 1).length;
      const bass = p.tracks.find((t) => t.role === "bass808")!;
      for (const n of bass.notes) expect(SCALE).toContain(n);
    }
    expect(snareOn3).toBeGreaterThan(90);
    expect(snareOn2).toBe(0);
    expect(rolls).toBeGreaterThan(50);
  });
});

describe("saved state", () => {
  it("upgrades a save from before kits, rolls and notes", () => {
    const old = {
      bpm: 100,
      swing: 0.2,
      pattern: {
        tracks: [
          {
            id: "kick",
            sound: "kick",
            role: "kick",
            steps: Array(16).fill(0).fill(1, 0, 1),
            muted: false,
            volume: 0.9,
          },
        ],
      },
    };
    const s = parseSavedState(JSON.stringify(old))!;
    expect(s.pattern.kit).toBe("classic");
    expect(s.volume).toBe(0.9);
    expect(s.pattern.tracks[0]!.rolls).toHaveLength(16);
    expect(s.pattern.tracks[0]!.steps[0]).toBe(1);
  });

  it("rejects unknown sounds and garbage", () => {
    expect(parseSavedState("not json")).toBeNull();
    expect(
      parseSavedState(JSON.stringify({ bpm: 1, swing: 0, pattern: { tracks: [{ sound: "nope" }] } })),
    ).toBeNull();
  });
});
