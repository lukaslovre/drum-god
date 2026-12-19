import { ROOT_808 } from "./trap";
import type { SoundDef } from "./types";
import { chain, envGain, filter, noise, osc } from "./util";

/**
 * Melody sounds, played live from the keyboard (see src/ui/keys.ts).
 * Same key as the 808 and bass (F), a few octaves up, so whatever note of the
 * scale you hit fits the beat. One-shots that ring out: nothing to hold.
 */

const F3 = ROOT_808 * 4;
const F4 = ROOT_808 * 8;

function base(id: string, hue: number, length: number) {
  return { id, name: "Melodija", role: "lead" as const, hue, length, pitched: true };
}

const hz = (root: number, pitch: number) => root * 2 ** (pitch / 12);

interface OptsFm {
  root: number;
  /** Modulator frequency as a multiple of the note: 1 = warm (Rhodes), 3.5 = bell. */
  ratio: number;
  /** Modulation depth at the strike; falls to `indexEnd` over `bark` seconds. */
  index: number;
  indexEnd: number;
  bark: number;
  decay: number;
  level: number;
}

/** Two-operator FM: the classic recipe for bells and electric piano. */
function makeFm(id: string, hue: number, o: OptsFm): SoundDef {
  return {
    ...base(id, hue, o.decay + 0.1),
    play(ctx, out, t, vel, pitch) {
      const f = hz(o.root, pitch);
      const carrier = osc(ctx, "sine", f, t, o.decay + 0.05);
      const mod = osc(ctx, "sine", f * o.ratio, t, o.decay + 0.05);
      const depth = ctx.createGain();
      // Harder hits are brighter: more modulation at the strike.
      depth.gain.setValueAtTime(f * o.index * (0.5 + 0.5 * vel), t);
      depth.gain.exponentialRampToValueAtTime(Math.max(f * o.indexEnd, 0.01), t + o.bark);
      mod.connect(depth);
      depth.connect(carrier.frequency);
      chain(carrier, envGain(ctx, t, o.level * vel, o.decay, 0.002), out);
      return undefined;
    },
  };
}

/** Plucked synth: two detuned saws through a filter that snaps shut. */
function makePluck(id: string, hue: number): SoundDef {
  const decay = 0.45;
  return {
    ...base(id, hue, decay + 0.1),
    play(ctx, out, t, vel, pitch) {
      const f = hz(F4, pitch);
      const lp = filter(ctx, "lowpass", 300, 2);
      lp.frequency.setValueAtTime(300 + 4000 * vel, t);
      lp.frequency.exponentialRampToValueAtTime(300, t + 0.25);
      const a = osc(ctx, "sawtooth", f, t, decay + 0.05);
      const b = osc(ctx, "sawtooth", f, t, decay + 0.05);
      a.detune.value = -7;
      b.detune.value = 7;
      const env = envGain(ctx, t, 0.22 * vel, decay, 0.002);
      a.connect(lp);
      b.connect(lp);
      chain(lp, env, out);
      return undefined;
    },
  };
}

/** Dark piano: a few partials, the higher ones dying first, a soft hammer. */
function makePiano(id: string, hue: number): SoundDef {
  const decay = 1.6;
  const partials = [
    [1, 1, 1],
    [2, 0.45, 0.6],
    [3, 0.22, 0.35],
    [4, 0.1, 0.2],
  ] as const;
  return {
    ...base(id, hue, decay + 0.1),
    play(ctx, out, t, vel, pitch) {
      const f = hz(F3, pitch);
      const lp = filter(ctx, "lowpass", 900 + 1800 * vel, 0.6);
      lp.connect(out);
      for (const [mult, amp, len] of partials) {
        chain(
          osc(ctx, "sine", f * mult, t, decay * len),
          envGain(ctx, t, 0.3 * amp * vel, decay * len, 0.003),
          lp,
        );
      }
      chain(noise(ctx, t, 0.02), filter(ctx, "bandpass", 1200, 1), envGain(ctx, t, 0.05 * vel, 0.015), lp);
      return undefined;
    },
  };
}

/** Vibraphone: sine bars with a fast overtone and the motor's tremolo. */
function makeVibes(id: string, hue: number): SoundDef {
  const decay = 1.8;
  return {
    ...base(id, hue, decay + 0.1),
    play(ctx, out, t, vel, pitch) {
      const f = hz(F4, pitch);
      const trem = ctx.createGain();
      trem.gain.value = 0.8;
      const lfo = osc(ctx, "sine", 5.5, t, decay + 0.05);
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.2;
      lfo.connect(lfoDepth);
      lfoDepth.connect(trem.gain);
      trem.connect(out);
      chain(osc(ctx, "sine", f, t, decay), envGain(ctx, t, 0.3 * vel, decay, 0.002), trem);
      chain(osc(ctx, "sine", f * 4, t, 0.4), envGain(ctx, t, 0.08 * vel, 0.35, 0.001), trem);
      return undefined;
    },
  };
}

export const TRAP_LEADS = [
  {
    label: "zvona",
    sound: makeFm("lead.bells", 50, {
      root: F4,
      ratio: 3.5,
      index: 3,
      indexEnd: 0.05,
      bark: 0.6,
      decay: 1.4,
      level: 0.3,
    }),
  },
  { label: "pluck", sound: makePluck("lead.pluck", 170) },
  { label: "mračni klavir", sound: makePiano("lead.piano", 230) },
];

export const BOOMBAP_LEADS = [
  {
    label: "rhodes",
    sound: makeFm("lead.rhodes", 25, {
      root: F3,
      ratio: 1,
      index: 1.8,
      indexEnd: 0.15,
      bark: 0.3,
      decay: 1.8,
      level: 0.34,
    }),
  },
  { label: "vibrafon", sound: makeVibes("lead.vibes", 300) },
];
