import type { SoundDef, VoiceHandle } from "./types";
import { chain, envGain, filter, noise, osc, saturator } from "./util";

/**
 * The built-in kit. Every sound is a "recipe" synthesized live with Web Audio,
 * no sample files needed. Adding a sound = adding one entry here.
 */

const kick: SoundDef = {
  id: "kick",
  name: "Kick",
  role: "kick",
  hue: 12,
  length: 0.6,
  play(ctx, out, t, vel) {
    const body = osc(ctx, "sine", 160, t, 0.6);
    body.frequency.exponentialRampToValueAtTime(52, t + 0.07);
    body.frequency.exponentialRampToValueAtTime(42, t + 0.4);
    const bodyEnv = envGain(ctx, t, 0.9 * vel, 0.5, 0.002);
    const sat = saturator(ctx, 0.35);
    const level = ctx.createGain();
    level.gain.value = 0.6;
    chain(body, bodyEnv, sat, level, out);

    // Short click on top so it cuts through on small speakers.
    const click = noise(ctx, t, 0.01);
    const clickEnv = envGain(ctx, t, 0.25 * vel, 0.008);
    chain(click, filter(ctx, "highpass", 1800), clickEnv, out);
  },
};

const snare: SoundDef = {
  id: "snare",
  name: "Snare",
  role: "snare",
  hue: 45,
  length: 0.35,
  play(ctx, out, t, vel) {
    const toneEnv = envGain(ctx, t, 0.27 * vel, 0.11);
    const a = osc(ctx, "triangle", 190, t, 0.15);
    const b = osc(ctx, "triangle", 330, t, 0.15);
    a.frequency.exponentialRampToValueAtTime(160, t + 0.1);
    a.connect(toneEnv);
    b.connect(toneEnv);
    toneEnv.connect(out);

    const n = noise(ctx, t, 0.3);
    const nEnv = envGain(ctx, t, 0.34 * vel, 0.22);
    chain(n, filter(ctx, "highpass", 1400), filter(ctx, "peaking", 4500, 1), nEnv, out);
  },
};

const clap: SoundDef = {
  id: "clap",
  name: "Clap",
  role: "clap",
  hue: 330,
  length: 0.4,
  play(ctx, out, t, vel) {
    const n = noise(ctx, t, 0.4);
    const bp = filter(ctx, "bandpass", 1150, 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // Three quick bursts, then a tail: that's what makes it a clap.
    for (const [i, off] of [0, 0.011, 0.023].entries()) {
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime((1.4 - i * 0.15) * vel, t + off + 0.001);
      g.gain.exponentialRampToValueAtTime(0.14 * vel, t + off + 0.010);
    }
    g.gain.setValueAtTime(1.2 * vel, t + 0.034);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    g.gain.setValueAtTime(0, t + 0.301);
    chain(n, bp, g, out);
  },
};

/** Six detuned squares at inharmonic ratios = classic analog metallic hat. */
const HAT_FREQS = [205.3, 304.4, 369.6, 522.7, 540, 800];

function metal(ctx: BaseAudioContext, out: AudioNode, t: number, vel: number, decay: number): VoiceHandle {
  const env = envGain(ctx, t, 1.2 * vel, decay);
  const hp = filter(ctx, "highpass", 7000);
  const bp = filter(ctx, "bandpass", 10000, 0.8);
  const oscs = HAT_FREQS.map((f) => osc(ctx, "square", f, t, decay + 0.05));
  const sum = ctx.createGain();
  sum.gain.value = 0.35;
  for (const o of oscs) o.connect(sum);
  chain(sum, bp, hp, env, out);
  return {
    stop(time) {
      env.gain.cancelScheduledValues(time);
      env.gain.setTargetAtTime(0, time, 0.008);
    },
  };
}

const hat: SoundDef = {
  id: "hat",
  name: "Hat",
  role: "hat",
  hue: 190,
  choke: "hat",
  length: 0.12,
  play: (ctx, out, t, vel) => metal(ctx, out, t, vel, 0.055),
};

const openhat: SoundDef = {
  id: "openhat",
  name: "Open Hat",
  role: "openhat",
  hue: 205,
  choke: "hat",
  length: 0.5,
  play: (ctx, out, t, vel) => metal(ctx, out, t, vel * 0.9, 0.38),
};

const tom: SoundDef = {
  id: "tom",
  name: "Tom",
  role: "tom",
  hue: 270,
  length: 0.45,
  play(ctx, out, t, vel) {
    const o = osc(ctx, "sine", 210, t, 0.45);
    o.frequency.exponentialRampToValueAtTime(115, t + 0.25);
    const level = ctx.createGain();
    level.gain.value = 0.5;
    chain(o, envGain(ctx, t, 0.75 * vel, 0.38, 0.002), saturator(ctx, 0.2), level, out);
    const n = noise(ctx, t, 0.03);
    chain(n, filter(ctx, "bandpass", 600, 1), envGain(ctx, t, 0.15 * vel, 0.03), out);
  },
};

const cowbell: SoundDef = {
  id: "cowbell",
  name: "Cowbell",
  role: "perc",
  hue: 95,
  length: 0.4,
  play(ctx, out, t, vel) {
    const env = envGain(ctx, t, 0.5 * vel, 0.3);
    const sum = ctx.createGain();
    sum.gain.value = 0.5;
    osc(ctx, "square", 540, t, 0.35).connect(sum);
    osc(ctx, "square", 800, t, 0.35).connect(sum);
    chain(sum, filter(ctx, "bandpass", 900, 2.5), env, out);
  },
};

const zap: SoundDef = {
  id: "zap",
  name: "Zap",
  role: "fx",
  hue: 150,
  length: 0.25,
  play(ctx, out, t, vel) {
    const o = osc(ctx, "sawtooth", 2400, t, 0.2);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.14);
    const lp = filter(ctx, "lowpass", 5000, 6);
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    chain(o, lp, envGain(ctx, t, 0.25 * vel, 0.17), out);
  },
};

export const KIT: SoundDef[] = [kick, snare, clap, hat, openhat, tom, cowbell, zap];

export const SOUNDS: Record<string, SoundDef> = Object.fromEntries(KIT.map((s) => [s.id, s]));
