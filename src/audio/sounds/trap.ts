import type { Role } from "../../model/pattern";
import type { SoundDef, VoiceHandle } from "./types";
import { chain, envGain, fadeOut, filter, noise, osc, saturator } from "./util";

/**
 * Trap sounds. Each one is a factory with a few parameters, so the sound lab
 * (lab.html) can offer variants side by side and the kit picks one.
 */

/** F1: a common trap key, and low enough to feel without vanishing on laptop speakers. */
export const ROOT_808 = 43.65;

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** Name of the note `semitones` above the 808 root (F). */
export function noteName(semitones: number): string {
  return NOTE_NAMES[(((5 + semitones) % 12) + 12) % 12]!;
}

function base(id: string, name: string, role: Role, hue: number, length: number) {
  return { id, name, role, hue, length };
}

/** Gain node that can be cut quickly: used for choke groups (808 is monophonic, hats choke each other). */
function cuttable(g: GainNode): VoiceHandle {
  return {
    stop(time) {
      fadeOut(g, time);
    },
  };
}

export interface Opts808 {
  decay: number;
  drive: number;
  /** Start pitch as a multiple of the note: the "boom" at the front. */
  punch: number;
  level: number;
}

export function make808(id: string, o: Opts808): SoundDef {
  return {
    ...base(id, "808", "bass808", 350, o.decay + 0.2),
    choke: "808",
    pitched: true,
    play(ctx, out, t, vel, pitch) {
      const f = ROOT_808 * 2 ** (pitch / 12);
      const body = osc(ctx, "sine", f * o.punch, t, o.decay + 0.1);
      body.frequency.exponentialRampToValueAtTime(f, t + 0.045);
      const env = envGain(ctx, t, vel, o.decay, 0.003);
      // Saturation adds harmonics, which is what makes an 808 audible on small speakers.
      const sat = saturator(ctx, o.drive);
      const level = ctx.createGain();
      level.gain.value = o.level;
      chain(body, env, sat, level, out);
      return cuttable(env);
    },
  };
}

export interface OptsKick {
  tone: number;
  decay: number;
  click: number;
  drive: number;
}

export function makeKick(id: string, o: OptsKick): SoundDef {
  return {
    ...base(id, "Kick", "trapkick", 12, o.decay + 0.15),
    play(ctx, out, t, vel) {
      const body = osc(ctx, "sine", o.tone * 4, t, o.decay + 0.1);
      body.frequency.exponentialRampToValueAtTime(o.tone, t + 0.035);
      const level = ctx.createGain();
      level.gain.value = 0.6;
      chain(body, envGain(ctx, t, vel, o.decay, 0.001), saturator(ctx, o.drive), level, out);
      const n = noise(ctx, t, 0.012);
      chain(n, filter(ctx, "highpass", 2500), envGain(ctx, t, o.click * vel, 0.01), out);
      return undefined;
    },
  };
}

export interface OptsSnare {
  tone: number;
  body: number;
  noiseDecay: number;
  brightness: number;
}

export function makeSnare(id: string, o: OptsSnare): SoundDef {
  return {
    ...base(id, "Snare", "trapsnare", 45, o.noiseDecay + 0.1),
    play(ctx, out, t, vel) {
      const tone = osc(ctx, "triangle", o.tone * 1.4, t, 0.15);
      tone.frequency.exponentialRampToValueAtTime(o.tone, t + 0.03);
      chain(tone, envGain(ctx, t, o.body * vel, 0.09), out);
      const n = noise(ctx, t, o.noiseDecay + 0.05);
      chain(
        n,
        filter(ctx, "highpass", 1800),
        filter(ctx, "peaking", o.brightness, 1.2),
        envGain(ctx, t, 0.42 * vel, o.noiseDecay),
        out,
      );
      return undefined;
    },
  };
}

export interface OptsClap {
  freq: number;
  spread: number;
  tail: number;
  q: number;
}

export function makeClap(id: string, o: OptsClap): SoundDef {
  return {
    ...base(id, "Clap", "trapclap", 330, o.tail + 0.15),
    play(ctx, out, t, vel) {
      const n = noise(ctx, t, o.tail + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      const bursts = o.spread > 0 ? [0, o.spread, o.spread * 2.1] : [0];
      bursts.forEach((off, i) => {
        g.gain.setValueAtTime(0.0001, t + off);
        g.gain.exponentialRampToValueAtTime((1.3 - i * 0.15) * vel, t + off + 0.001);
        g.gain.exponentialRampToValueAtTime(0.12 * vel, t + off + 0.009);
      });
      const end = (bursts.at(-1) ?? 0) + 0.011;
      g.gain.setValueAtTime(1.1 * vel, t + end);
      g.gain.exponentialRampToValueAtTime(0.0001, t + end + o.tail);
      g.gain.setValueAtTime(0, t + end + o.tail + 0.001);
      chain(n, filter(ctx, "bandpass", o.freq, o.q), g, out);
      return undefined;
    },
  };
}

export interface OptsHat {
  decay: number;
  /** "noise" = clean digital hat, "metal" = analog square-wave hat. */
  source: "noise" | "metal";
  cutoff: number;
  level: number;
}

const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

export function makeHat(id: string, name: string, role: Role, hue: number, o: OptsHat): SoundDef {
  return {
    ...base(id, name, role, hue, o.decay + 0.08),
    choke: "hat",
    play(ctx, out, t, vel) {
      const env = envGain(ctx, t, o.level * vel, o.decay);
      const hp = filter(ctx, "highpass", o.cutoff);
      if (o.source === "noise") {
        chain(noise(ctx, t, o.decay + 0.05), hp, env, out);
      } else {
        const sum = ctx.createGain();
        sum.gain.value = 0.35;
        for (const f of METAL) osc(ctx, "square", f * 1.3, t, o.decay + 0.05).connect(sum);
        chain(sum, filter(ctx, "bandpass", 11000, 0.8), hp, env, out);
      }
      return cuttable(env);
    },
  };
}

export interface OptsPerc {
  /** "rim" = rim click, "block" = woodblock, "conga" = low hand drum. */
  kind: "rim" | "block" | "conga";
}

export function makePerc(id: string, name: string, role: Role, hue: number, o: OptsPerc): SoundDef {
  const length = o.kind === "conga" ? 0.35 : 0.15;
  return {
    ...base(id, name, role, hue, length),
    play(ctx, out, t, vel) {
      if (o.kind === "rim") {
        chain(osc(ctx, "triangle", 1750, t, 0.04), envGain(ctx, t, 0.45 * vel, 0.03), out);
        chain(noise(ctx, t, 0.02), filter(ctx, "bandpass", 3500, 2), envGain(ctx, t, 0.35 * vel, 0.015), out);
      } else if (o.kind === "block") {
        const b = osc(ctx, "sine", 1050, t, 0.1);
        b.frequency.exponentialRampToValueAtTime(900, t + 0.05);
        chain(b, envGain(ctx, t, 0.5 * vel, 0.07), out);
      } else {
        const c = osc(ctx, "sine", 330, t, 0.3);
        c.frequency.exponentialRampToValueAtTime(240, t + 0.08);
        chain(c, envGain(ctx, t, 0.55 * vel, 0.25, 0.002), out);
        chain(
          noise(ctx, t, 0.02),
          filter(ctx, "bandpass", 1200, 1.5),
          envGain(ctx, t, 0.2 * vel, 0.015),
          out,
        );
      }
      return undefined;
    },
  };
}

/**
 * Variants per slot, for the sound lab. The kit uses one of each (see kits.ts).
 * Labels are what the lab shows next to the letter.
 */
export const TRAP_VARIANTS: Record<string, { label: string; sound: SoundDef }[]> = {
  "808": [
    { label: "čisti", sound: make808("trap.808.a", { decay: 1.1, drive: 0.25, punch: 2.2, level: 0.55 }) },
    { label: "prljavi", sound: make808("trap.808.b", { decay: 1.3, drive: 0.85, punch: 2.5, level: 0.42 }) },
    {
      label: "kratki punch",
      sound: make808("trap.808.c", { decay: 0.55, drive: 0.5, punch: 3.5, level: 0.5 }),
    },
    {
      label: "dugi duboki",
      sound: make808("trap.808.d", { decay: 1.9, drive: 0.4, punch: 1.8, level: 0.52 }),
    },
  ],
  kick: [
    { label: "punchy", sound: makeKick("trap.kick.a", { tone: 55, decay: 0.22, click: 0.35, drive: 0.4 }) },
    { label: "tvrdi", sound: makeKick("trap.kick.b", { tone: 62, decay: 0.16, click: 0.6, drive: 0.7 }) },
    { label: "mekani", sound: makeKick("trap.kick.c", { tone: 50, decay: 0.3, click: 0.12, drive: 0.15 }) },
  ],
  snare: [
    {
      label: "tijesni",
      sound: makeSnare("trap.snare.a", { tone: 210, body: 0.25, noiseDecay: 0.14, brightness: 5000 }),
    },
    {
      label: "debeli",
      sound: makeSnare("trap.snare.b", { tone: 180, body: 0.35, noiseDecay: 0.26, brightness: 3500 }),
    },
    {
      label: "svijetli",
      sound: makeSnare("trap.snare.c", { tone: 240, body: 0.18, noiseDecay: 0.18, brightness: 8000 }),
    },
  ],
  clap: [
    { label: "tijesni", sound: makeClap("trap.clap.a", { freq: 1400, spread: 0.009, tail: 0.18, q: 1.3 }) },
    { label: "široki", sound: makeClap("trap.clap.b", { freq: 1100, spread: 0.014, tail: 0.38, q: 0.9 }) },
    { label: "snap", sound: makeClap("trap.clap.c", { freq: 2600, spread: 0, tail: 0.07, q: 2.5 }) },
  ],
  hat: [
    {
      label: "digitalni",
      sound: makeHat("trap.hat.a", "Hat", "traphat", 190, {
        decay: 0.03,
        source: "noise",
        cutoff: 9000,
        level: 0.5,
      }),
    },
    {
      label: "metalni",
      sound: makeHat("trap.hat.b", "Hat", "traphat", 190, {
        decay: 0.04,
        source: "metal",
        cutoff: 7500,
        level: 1.5,
      }),
    },
    {
      label: "šuškavi",
      sound: makeHat("trap.hat.c", "Hat", "traphat", 190, {
        decay: 0.055,
        source: "noise",
        cutoff: 6000,
        level: 0.5,
      }),
    },
  ],
  openhat: [
    {
      label: "digitalni",
      sound: makeHat("trap.openhat.a", "Open Hat", "openhat", 205, {
        decay: 0.32,
        source: "noise",
        cutoff: 8000,
        level: 0.28,
      }),
    },
    {
      label: "metalni",
      sound: makeHat("trap.openhat.b", "Open Hat", "openhat", 205, {
        decay: 0.42,
        source: "metal",
        cutoff: 7000,
        level: 0.95,
      }),
    },
  ],
  rim: [
    { label: "rim", sound: makePerc("trap.rim.a", "Rim", "perc", 95, { kind: "rim" }) },
    { label: "woodblock", sound: makePerc("trap.rim.b", "Rim", "perc", 95, { kind: "block" }) },
  ],
  perc: [
    { label: "conga", sound: makePerc("trap.perc.a", "Perc", "tom", 270, { kind: "conga" }) },
    { label: "woodblock", sound: makePerc("trap.perc.b", "Perc", "tom", 270, { kind: "block" }) },
  ],
};
