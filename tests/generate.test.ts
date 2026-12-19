import { describe, expect, it } from "vitest";
import { distance, generateBeat, generateRow, newBeat } from "../src/model/generate";
import { type Pattern, SCALE, type Track } from "../src/model/pattern";
import { createKitPattern } from "../src/model/presets";
import { createRng } from "../src/model/rng";
import { groupOf } from "../src/model/styles";

const trap = () => createKitPattern("trap");
const row = (p: Pattern, group: string): Track => p.tracks.find((t) => groupOf(t.role) === group)!;
const rows = (p: Pattern, group: string) => p.tracks.filter((t) => groupOf(t.role) === group);
const on = (t: Track) => t.steps.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
const str = (t: Track) => t.steps.map((v) => (v > 0 ? "x" : "-")).join("");

const beats = Array.from({ length: 400 }, (_, seed) => generateBeat(trap(), createRng(seed)));

describe("trap generator: the few hard rules", () => {
  it("kick and 808 on the 1, snare on beat 3, never a kick on the snare", () => {
    for (const b of beats) {
      expect(row(b, "kick").steps[0]).toBeGreaterThan(0);
      expect(row(b, "bass").steps[0]).toBeGreaterThan(0);
      expect(row(b, "snare").steps[8]).toBeGreaterThan(0);
      expect(row(b, "kick").steps[8]).toBe(0);
    }
  });

  it("the 808 plays with the kick: at most one 808 hit without a kick", () => {
    for (const b of beats) {
      const kick = new Set(on(row(b, "kick")));
      expect(on(row(b, "bass")).filter((s) => !kick.has(s)).length).toBeLessThanOrEqual(1);
    }
  });

  it("808 notes stay in the scale and start on the root", () => {
    for (const b of beats) {
      const bass = row(b, "bass");
      expect(bass.notes[0]).toBe(0);
      for (const n of bass.notes) expect(SCALE).toContain(n);
    }
  });

  it("open hat never on top of a closed hat, at most two per bar", () => {
    for (const b of beats) {
      const open = on(row(b, "openhat"));
      expect(open.length).toBeLessThanOrEqual(2);
      for (const s of open) expect(row(b, "hat").steps[s]).toBe(0);
    }
  });

  it("percussion stays out of the kick and snare", () => {
    for (const b of beats) {
      const busy = new Set([...on(row(b, "kick")), 8]);
      for (const t of rows(b, "perc")) for (const s of on(t)) expect(busy.has(s)).toBe(false);
    }
  });

  it("at most one percussion row plays", () => {
    for (const b of beats)
      expect(rows(b, "perc").filter((t) => on(t).length > 0).length).toBeLessThanOrEqual(1);
  });

  it("never three kicks in a row", () => {
    for (const b of beats) expect(str(row(b, "kick"))).not.toContain("xxx");
  });
});

describe("trap generator: room to explore", () => {
  it("lots of different kicks, hats and whole beats", () => {
    const kicks = new Set(beats.slice(0, 200).map((b) => str(row(b, "kick"))));
    const hats = new Set(beats.slice(0, 200).map((b) => str(row(b, "hat"))));
    const whole = new Set(beats.slice(0, 200).map((b) => b.tracks.map(str).join("|")));
    expect(kicks.size).toBeGreaterThan(40);
    expect(hats.size).toBeGreaterThan(80);
    // Novi beat also steers away from recent beats, so a rare repeat here is never heard twice.
    expect(whole.size).toBeGreaterThan(195);
  });

  it("rolls and open hats show up, but not on every beat", () => {
    const withRolls = beats.filter((b) => row(b, "hat").rolls.some((r) => r > 1)).length;
    const withOpen = beats.filter((b) => on(row(b, "openhat")).length > 0).length;
    expect(withRolls).toBeGreaterThan(beats.length * 0.5);
    expect(withRolls).toBeLessThan(beats.length);
    expect(withOpen).toBeGreaterThan(beats.length * 0.3);
    expect(withOpen).toBeLessThan(beats.length * 0.9);
  });

  it("is deterministic for a seed", () => {
    expect(generateBeat(trap(), createRng(7))).toEqual(generateBeat(trap(), createRng(7)));
  });

  it("Novi beat moves away from what was just heard", () => {
    const rng = createRng(3);
    const recent: Pattern[] = [];
    let p = trap();
    let total = 0;
    for (let n = 0; n < 30; n++) {
      recent.push(p);
      if (recent.length > 6) recent.shift();
      const next = newBeat(p, rng, recent);
      total += distance(next, p);
      p = next;
    }
    expect(total / 30).toBeGreaterThan(12);
  });
});

describe("row dice", () => {
  it("a new kick brings a new 808 line that still follows it", () => {
    const base = generateBeat(trap(), createRng(1));
    const ki = base.tracks.findIndex((t) => groupOf(t.role) === "kick");
    for (let seed = 0; seed < 50; seed++) {
      const out = generateRow(base, ki, createRng(seed));
      const kick = new Set(on(row(out, "kick")));
      expect(on(row(out, "bass")).filter((s) => !kick.has(s)).length).toBeLessThanOrEqual(1);
      // Other rows are untouched (apart from the 808).
      expect(row(out, "snare")).toEqual(row(base, "snare"));
    }
  });
});

describe("boom bap generator", () => {
  const bb = Array.from({ length: 300 }, (_, seed) =>
    generateBeat(createKitPattern("boombap"), createRng(seed)),
  );

  it("backbeat on 2 and 4, kick on the 1 and never on the snare", () => {
    for (const b of bb) {
      const snare = row(b, "snare");
      expect(snare.steps[4]).toBe(1);
      expect(snare.steps[12]).toBe(1);
      expect(row(b, "kick").steps[0]).toBeGreaterThan(0);
      expect(row(b, "kick").steps[4]).toBe(0);
      expect(row(b, "kick").steps[12]).toBe(0);
    }
  });

  it("other snare hits are quiet ghosts, at most four", () => {
    for (const b of bb) {
      const ghosts = on(row(b, "snare")).filter((s) => s !== 4 && s !== 12);
      expect(ghosts.length).toBeLessThanOrEqual(4);
      for (const s of ghosts) expect(row(b, "snare").steps[s]).toBeLessThanOrEqual(0.35);
    }
    expect(bb.some((b) => on(row(b, "snare")).length > 2)).toBe(true);
  });

  it("no trap rolls: at most one double per bar", () => {
    for (const b of bb) {
      const rolls = row(b, "hat").rolls.filter((r) => r > 1);
      expect(rolls.length).toBeLessThanOrEqual(1);
      for (const r of rolls) expect(r).toBe(2);
    }
  });

  it("bass follows the kick and stays in the scale", () => {
    for (const b of bb) {
      const kick = new Set(on(row(b, "kick")));
      const bass = row(b, "bass");
      expect(on(bass).filter((s) => !kick.has(s)).length).toBeLessThanOrEqual(1);
      expect(bass.notes[0]).toBe(0);
      for (const n of bass.notes) expect(SCALE).toContain(n);
    }
  });

  it("hats are accented: not every hit at the same loudness", () => {
    const flat = bb.filter((b) => new Set(row(b, "hat").steps.filter((v) => v > 0)).size === 1).length;
    expect(flat).toBeLessThan(bb.length * 0.1);
  });

  it("varied, and the shaker plays in some beats", () => {
    expect(new Set(bb.map((b) => str(row(b, "kick")))).size).toBeGreaterThan(30);
    const shaker = bb.filter((b) => on(row(b, "shaker")).length > 0).length;
    expect(shaker).toBeGreaterThan(bb.length * 0.2);
    expect(shaker).toBeLessThan(bb.length * 0.8);
  });
});
