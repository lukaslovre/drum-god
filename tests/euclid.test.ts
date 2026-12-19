import { describe, expect, it } from "vitest";
import { applyEuclid, euclid, matchesEuclid } from "../src/model/euclid";
import { setStep } from "../src/model/pattern";
import { createKitPattern } from "../src/model/presets";

const str = (b: boolean[]) => b.map((x) => (x ? "x" : ".")).join("");

describe("euclid", () => {
  it("spreads hits evenly", () => {
    expect(str(euclid({ hits: 4, length: 16, rotate: 0 }))).toBe("x...x...x...x...");
    expect(str(euclid({ hits: 3, length: 8, rotate: 0 })).slice(0, 8)).toBe("x..x..x.");
    expect(str(euclid({ hits: 0, length: 16, rotate: 0 }))).toBe("................");
    expect(str(euclid({ hits: 16, length: 16, rotate: 0 }))).toBe("xxxxxxxxxxxxxxxx");
  });

  it("rotates and repeats short cycles across the bar", () => {
    expect(str(euclid({ hits: 4, length: 16, rotate: 2 }))).toBe("..x...x...x...x.");
    expect(str(euclid({ hits: 2, length: 6, rotate: 0 }))).toBe("x..x..x..x..x..x");
  });

  it("clamps silly input", () => {
    expect(euclid({ hits: 99, length: 99, rotate: -3 })).toHaveLength(16);
    expect(str(euclid({ hits: 5, length: 3, rotate: 0 }))).toBe("x".repeat(16));
  });

  it("applying keeps velocity and roll of hits that stay", () => {
    let p = createKitPattern("trap");
    p = setStep(p, 4, 0, 0.45);
    p = {
      ...p,
      tracks: p.tracks.map((t, i) =>
        i === 4 ? { ...t, rolls: t.rolls.map((r, s) => (s === 0 ? 3 : r)) } : t,
      ),
    };
    const out = applyEuclid(p, 4, { hits: 4, length: 16, rotate: 0 }).tracks[4]!;
    expect(out.steps[0]).toBe(0.45);
    expect(out.rolls[0]).toBe(3);
    expect(out.steps[1]).toBe(0);
    expect(out.rolls[1]).toBe(1);
    expect(matchesEuclid(out)).toBe(true);
    expect(matchesEuclid(setStep({ ...p, tracks: [out] }, 0, 2, 0.8).tracks[0]!)).toBe(false);
  });
});
