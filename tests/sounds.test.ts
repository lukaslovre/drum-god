import { describe, expect, it } from "vitest";
import { patternLength, schedulePattern } from "../src/audio/render";
import { KIT } from "../src/audio/sounds/kit";
import { randomizePattern } from "../src/model/pattern";
import { createRng } from "../src/model/rng";
import { createDefaultPattern, offline, render, SR, stats } from "./helpers";

async function renderSound(id: string, vel = 1) {
  const sound = KIT.find((s) => s.id === id)!;
  const ctx = offline(sound.length + 0.3);
  sound.play(ctx, ctx.destination, 0.01, vel);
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
    const kick = stats((await renderSound("kick")).data, 0, SR * 0.3);
    const hat = stats((await renderSound("hat")).data, 0, SR * 0.05);
    expect(kick.zcr).toBeLessThan(700);
    expect(hat.zcr).toBeGreaterThan(5000);
  });
});

describe("full mix", () => {
  it("default and random beats render without clipping or silence", async () => {
    const patterns = [
      createDefaultPattern(),
      ...[1, 2, 3, 4, 5].map((s) => randomizePattern(createDefaultPattern(), createRng(s))),
    ];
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
    const base = createDefaultPattern();
    const only = (ids: Record<string, number[]>) => ({
      tracks: base.tracks.map((t) => ({
        ...t,
        steps: t.steps.map((_, i) => (ids[t.sound]?.includes(i) ? 1 : 0)),
      })),
    });
    const renderTail = async (p: ReturnType<typeof only>) => {
      const ctx = offline(1);
      schedulePattern(ctx, p, 120, 0, 1);
      const d = await render(ctx);
      // window just after the closed hat (step 1 = 0.125s) has finished
      return stats(d, Math.floor(0.22 * SR), Math.floor(0.3 * SR)).rms;
    };
    const open = await renderTail(only({ openhat: [0] }));
    const choked = await renderTail(only({ openhat: [0], hat: [1] }));
    expect(choked).toBeLessThan(open * 0.3);
  });
});
