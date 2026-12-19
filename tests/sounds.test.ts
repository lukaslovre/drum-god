import { describe, expect, it } from "vitest";
import { KITS } from "../src/audio/kits";
import { patternLength, schedulePattern } from "../src/audio/render";
import { ALL_SOUNDS as KIT } from "../src/audio/sounds/index";
import { generateBeat } from "../src/model/generate";
import { createKitPattern } from "../src/model/presets";
import { createRng } from "../src/model/rng";
import { offline, render, SR, stats } from "./helpers";

async function renderSound(id: string, vel = 1, pitch = 0) {
  const sound = KIT.find((s) => s.id === id)!;
  const ctx = offline(sound.length + 0.3);
  sound.play(ctx, ctx.destination, 0.01, vel, pitch);
  return { sound, data: await render(ctx) };
}

describe("every kit sound", () => {
  for (const s of KIT) {
    it(`${s.id}: audible, not clipping, decays to silence`, async () => {
      const { data } = await renderSound(s.id);
      const all = stats(data);
      expect(all.nan).toBe(false);
      expect(all.peak).toBeGreaterThan(0.05);
      expect(all.peak).toBeLessThanOrEqual(1);
      const tail = stats(data, Math.floor((s.length + 0.1) * SR));
      expect(tail.peak).toBeLessThan(0.01);
    });
  }

  it("velocity makes sounds quieter", async () => {
    for (const s of KIT) {
      const loud = stats((await renderSound(s.id, 1)).data).rms;
      const soft = stats((await renderSound(s.id, 0.45)).data).rms;
      expect(soft).toBeLessThan(loud * 0.8);
    }
  });

  it("kick is dark, hat is bright", async () => {
    const kick = stats((await renderSound("bb.kick.a")).data, 0, SR * 0.3);
    const hat = stats((await renderSound("bb.hat.a")).data, 0, SR * 0.05);
    expect(kick.zcr).toBeLessThan(700);
    expect(hat.zcr).toBeGreaterThan(5000);
  });
});

describe("full mix", () => {
  it("every kit's default and random beats render without clipping or silence", async () => {
    const patterns = KITS.flatMap((k) => [
      createKitPattern(k.id),
      ...[1, 2, 3].map((s) => generateBeat(createKitPattern(k.id), createRng(s))),
    ]);
    for (const p of patterns) {
      const len = patternLength(120, 2);
      const ctx = offline(len + 0.6);
      schedulePattern(ctx, p, 120, 0.2, 2);
      const st = stats(await render(ctx));
      expect(st.nan).toBe(false);
      expect(st.peak).toBeLessThanOrEqual(1);
      expect(st.rms).toBeGreaterThan(0.02);
    }
  });

  it("closed hat chokes the open hat", async () => {
    const base = createKitPattern("boombap");
    const only = (ids: Record<string, number[]>) => ({
      ...base,
      tracks: base.tracks.map((t) => ({
        ...t,
        steps: t.steps.map((_, i) => (ids[t.sound]?.includes(i) ? 1 : 0)),
      })),
    });
    const renderTail = async (p: ReturnType<typeof only>) => {
      const ctx = offline(1);
      // Dry: the room's tail would hide the choke.
      schedulePattern(ctx, p, 120, 0, 1, 0, 0.9, false);
      const d = await render(ctx);
      // window just after the closed hat (step 1 = 0.125s) has finished
      return stats(d, Math.floor(0.22 * SR), Math.floor(0.3 * SR)).rms;
    };
    const open = await renderTail(only({ "bb.openhat.a": [0] }));
    const choked = await renderTail(only({ "bb.openhat.a": [0], "bb.hat.a": [1] }));
    expect(choked).toBeLessThan(open * 0.3);
  });

  it("the mix gives the snare a room tail and dips the 808 under the kick", async () => {
    const base = createKitPattern("trap");
    const only = (ids: string[]) => ({
      ...base,
      tracks: base.tracks.map((t) => ({
        ...t,
        steps: t.steps.map((_, i) => (ids.includes(t.sound) && i === 0 ? 1 : 0)),
      })),
    });
    const level = async (ids: string[], mix: boolean, from: number, to: number) => {
      const ctx = offline(1.2);
      schedulePattern(ctx, only(ids), 120, 0, 1, 0, 0.9, mix);
      return stats(await render(ctx), Math.floor(from * SR), Math.floor(to * SR)).rms;
    };
    // 0.4-0.6 s: the snare itself is gone, only the room is left.
    expect(await level(["trap.snare.a"], true, 0.4, 0.6)).toBeGreaterThan(
      (await level(["trap.snare.a"], false, 0.4, 0.6)) * 3,
    );
    // The 808 right after a kick is quieter with the mix (ducked), then recovers.
    const bassOnly = await level(["trap.808.a"], true, 0.01, 0.04);
    const withKick =
      (await level(["trap.808.a", "trap.kick.a"], true, 0.01, 0.04)) -
      (await level(["trap.kick.a"], true, 0.01, 0.04));
    expect(withKick).toBeLessThan(bassOnly);
  });
});

describe("808", () => {
  it("higher notes are higher in pitch", async () => {
    const low = stats((await renderSound("trap.808.a", 1, 0)).data, 0, SR * 0.5).zcr;
    const high = stats((await renderSound("trap.808.a", 1, 12)).data, 0, SR * 0.5).zcr;
    expect(high / low).toBeGreaterThan(1.6);
  });

  it("is monophonic: a new 808 cuts the old one", async () => {
    const base = createKitPattern("trap");
    const only808 = (hits: number[]) => ({
      ...base,
      tracks: base.tracks.map((t) => ({
        ...t,
        steps: t.steps.map((_, i) => (t.sound === "trap.808.a" && hits.includes(i) ? 1 : 0)),
      })),
    });
    const peakAt = async (hits: number[]) => {
      const ctx = offline(2);
      schedulePattern(ctx, only808(hits), 140, 0, 1);
      return stats(await render(ctx)).peak;
    };
    // Two overlapping 808s must not stack into a louder sound.
    expect(await peakAt([0, 1])).toBeLessThan((await peakAt([0])) * 1.2);
  });
});

describe("rolls", () => {
  it("a 3-roll plays three hits inside one step", async () => {
    const base = createKitPattern("trap");
    const p = {
      ...base,
      tracks: base.tracks.map((t) => ({
        ...t,
        steps: t.steps.map((_, i) => (t.sound === "trap.hat.a" && i === 0 ? 1 : 0)),
        rolls: t.rolls.map((_, i) => (i === 0 ? 3 : 1)),
      })),
    };
    const ctx = offline(0.4);
    schedulePattern(ctx, p, 140, 0, 1);
    const d = await render(ctx);
    // Count onsets: jumps from quiet to loud in 2 ms windows.
    const win = Math.floor(SR * 0.002);
    let onsets = 0;
    let quiet = true;
    for (let i = 0; i + win < d.length; i += win) {
      const loud = stats(d, i, i + win).peak > 0.05;
      if (loud && quiet) onsets++;
      quiet = stats(d, i, i + win).peak < 0.01;
    }
    expect(onsets).toBe(3);
  });
});
