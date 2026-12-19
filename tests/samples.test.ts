import { existsSync, readFileSync } from "node:fs";
import { OfflineAudioContext } from "node-web-audio-api";
import { describe, expect, it } from "vitest";
import { KITS } from "../src/audio/kits";
import { manifestFiles, registerSamples, type SampleManifest } from "../src/audio/samples";
import { ALL_SOUNDS, SOUNDS } from "../src/audio/sounds/index";
import { ROOT_808 } from "../src/audio/sounds/trap";
import { offline, render, SR, stats } from "./helpers";

/**
 * Samples are local only (samples/kits/, gitignored). With them on this machine these
 * tests check them like every other sound; without them they are skipped.
 */
const DIR = "samples/kits/";
const have = existsSync(`${DIR}kits.json`);

async function setup(): Promise<number> {
  const m = JSON.parse(readFileSync(`${DIR}kits.json`, "utf8")) as SampleManifest;
  const decoder = new OfflineAudioContext(2, 1, SR);
  const buffers = new Map<string, AudioBuffer>();
  for (const file of manifestFiles(m)) {
    const raw = readFileSync(DIR + file);
    const data = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
    buffers.set(file, (await decoder.decodeAudioData(data)) as unknown as AudioBuffer);
  }
  return registerSamples(m, buffers);
}

/** Fundamental of the steady part, by autocorrelation (first strong peak). */
function pitch(d: Float32Array, from: number, to: number): number {
  const a = Math.floor(from * SR);
  const n = Math.floor((to - from) * SR);
  const r = (lag: number) => {
    let s = 0;
    for (let i = a; i < a + n; i++) s += d[i]! * (d[i + lag] ?? 0);
    return s;
  };
  const lags = Array.from(
    { length: Math.floor(SR / 27) - Math.floor(SR / 130) },
    (_, i) => i + Math.floor(SR / 130),
  );
  const vals = lags.map(r);
  const max = Math.max(...vals);
  const i = vals.findIndex(
    (v, k) => v >= 0.9 * max && v >= (vals[k - 1] ?? -Infinity) && v >= (vals[k + 1] ?? -Infinity),
  );
  return SR / lags[i]!;
}

describe.skipIf(!have)("recorded samples", async () => {
  const added = have ? await setup() : 0;
  const samples = ALL_SOUNDS.filter((s) => /\.s\d+$/.test(s.id));

  it("every row of both kits leads with samples", () => {
    expect(added).toBeGreaterThan(40);
    for (const kit of KITS) for (const slot of kit.slots) expect(slot[0]!.sound.id).toMatch(/\.s\d+$/);
  });

  for (const s of samples) {
    it(`${s.id}: audible, not clipping, decays, responds to velocity`, async () => {
      const play = async (vel: number) => {
        const ctx = offline(s.length + 0.3);
        s.play(ctx, ctx.destination, 0.01, vel, 0);
        return render(ctx);
      };
      const d = await play(1);
      const all = stats(d);
      expect(all.nan).toBe(false);
      expect(all.peak).toBeGreaterThan(0.05);
      expect(all.peak).toBeLessThanOrEqual(1);
      expect(stats(d, Math.floor((s.length + 0.1) * SR)).peak).toBeLessThan(0.01);
      expect(stats(await play(0.45)).rms).toBeLessThan(all.rms * 0.8);
    });
  }

  it("pitched samples play in F: root and a fifth up", async () => {
    for (const s of samples.filter((x) => x.pitched)) {
      for (const semis of [0, 7]) {
        const ctx = offline(1);
        s.play(ctx, ctx.destination, 0, 1, semis);
        const hz = pitch(await render(ctx), 0.15, 0.35);
        const want = ROOT_808 * 2 ** ((s.octave ?? 1) - 1 + semis / 12);
        // Within a quarter tone, or an octave off (the strongest partial can be the 2nd harmonic).
        const cents = (1200 * Math.log2(hz / want)) % 1200;
        const off = Math.min(Math.abs(cents), 1200 - Math.abs(cents));
        expect(off, `${s.id} note ${semis}: ${hz.toFixed(1)} Hz, want ${want.toFixed(1)}`).toBeLessThan(50);
      }
    }
  });

  it("borrowed and synthesized sounds are still there", () => {
    expect(SOUNDS["trap.kick.a"]).toBeDefined();
    expect(KITS[0]!.slots[1]!.some((v) => v.label.endsWith("(sint.)"))).toBe(true);
  });
});
