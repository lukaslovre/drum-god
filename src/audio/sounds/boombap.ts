import type { Role } from "../../model/pattern";
import { make808, makeClap, makePerc, ROOT_808 } from "./trap";
import type { SoundDef, VoiceHandle } from "./types";
import { chain, envGain, fadeOut, filter, noise, osc, saturator } from "./util";

/**
 * Boom bap sounds (docs/boom-bap.md): 90s sampled-drum character, all synthesized.
 * Everything goes through `dust`: saturation, a low-pass that opens with velocity
 * (soft hits are darker, like real drums and the MPC's velocity filter), and a
 * bit of bit-crush on the dustier variants.
 */

const crushCache = new Map<number, Float32Array<ArrayBuffer>>();

/** Stepped wave-shaper curve: fewer bits = coarser steps = grit. */
function crusher(ctx: BaseAudioContext, bits: number): WaveShaperNode {
  let curve = crushCache.get(bits);
  if (!curve) {
    const n = 4096;
    const steps = 2 ** (bits - 1);
    curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.round(x * steps) / steps;
    }
    crushCache.set(bits, curve);
  }
  const ws = ctx.createWaveShaper();
  ws.curve = curve;
  return ws;
}

interface Dust {
  /** Low-pass at full velocity, Hz. */
  cutoff: number;
  /** Saturation 0..1. */
  drive: number;
  /** Share of the bit-crushed signal mixed in, 0..1. */
  crush?: number;
}

/** Input node of the "sampled record" chain into `out`. */
function dust(ctx: BaseAudioContext, out: AudioNode, vel: number, o: Dust): AudioNode {
  const sat = saturator(ctx, o.drive);
  // The low-pass rings a little above the saturator's ceiling: leave headroom.
  const level = ctx.createGain();
  level.gain.value = 0.7;
  const lp = filter(ctx, "lowpass", o.cutoff * (0.5 + 0.5 * vel), 0.5);
  const crush = o.crush ?? 0;
  if (crush > 0) {
    const dry = ctx.createGain();
    dry.gain.value = 1 - crush;
    const wet = ctx.createGain();
    wet.gain.value = crush;
    sat.connect(dry);
    chain(sat, crusher(ctx, 6), wet);
    dry.connect(lp);
    wet.connect(lp);
  } else {
    sat.connect(lp);
  }
  chain(lp, level, out);
  return sat;
}

function base(id: string, name: string, role: Role, hue: number, length: number) {
  return { id, name, role, hue, length };
}

function cuttable(g: GainNode): VoiceHandle {
  return {
    stop(time) {
      fadeOut(g, time);
    },
  };
}

// ---------- bass ----------

interface OptsBass {
  kind: "filtered" | "upright";
  decay: number;
}

/** Plucky, round bassline; one octave above the 808's F1, same key. */
function makeBass(id: string, o: OptsBass): SoundDef {
  return {
    ...base(id, "Bass", "bass", 350, o.decay + 0.15),
    choke: "bass",
    pitched: true,
    octave: 2,
    play(ctx, out, t, vel, pitch) {
      const f = ROOT_808 * 2 * 2 ** (pitch / 12);
      const env = envGain(ctx, t, 0.75 * vel, o.decay, 0.004);
      const level = ctx.createGain();
      level.gain.value = o.kind === "filtered" ? 0.55 : 1;
      if (o.kind === "filtered") {
        // Saw + sine through a closing low-pass: the "low-passed record" bass.
        const lp = filter(ctx, "lowpass", 900, 1);
        lp.frequency.setValueAtTime(900 * (0.6 + 0.4 * vel), t);
        lp.frequency.exponentialRampToValueAtTime(350, t + 0.08);
        const mix = ctx.createGain();
        mix.gain.value = 0.5;
        osc(ctx, "sawtooth", f, t, o.decay + 0.1).connect(mix);
        osc(ctx, "sine", f, t, o.decay + 0.1).connect(mix);
        chain(mix, lp, env, saturator(ctx, 0.3), level, out);
      } else {
        // Upright: triangle + sine with a finger thump.
        const mix = ctx.createGain();
        mix.gain.value = 0.6;
        osc(ctx, "triangle", f, t, o.decay + 0.1).connect(mix);
        osc(ctx, "sine", f, t, o.decay + 0.1).connect(mix);
        chain(mix, filter(ctx, "lowpass", 600), env, level, out);
        chain(
          noise(ctx, t, 0.03),
          filter(ctx, "bandpass", 200, 1.5),
          envGain(ctx, t, 0.5 * vel, 0.02),
          level,
        );
      }
      return cuttable(env);
    },
  };
}

const sub808 = make808("bb.bass.c", { decay: 0.5, drive: 0.2, punch: 1.3, level: 0.55 });

// ---------- kick ----------

interface OptsKick {
  decay: number;
  dust: Dust;
}

function makeKick(id: string, o: OptsKick): SoundDef {
  return {
    ...base(id, "Kick", "kick", 12, o.decay + 0.2),
    play(ctx, out, t, vel) {
      const input = dust(ctx, out, vel, o.dust);
      // Thick low end, scooped boxiness: sounds like a sampled kick, not a sine.
      const low = filter(ctx, "peaking", 60, 1);
      low.gain.value = 3;
      const box = filter(ctx, "peaking", 160, 1.2);
      box.gain.value = -4;
      const level = ctx.createGain();
      level.gain.value = 0.7;
      chain(low, box, level, input);

      const body = osc(ctx, "sine", 150, t, o.decay + 0.1);
      body.frequency.exponentialRampToValueAtTime(55, t + 0.05);
      chain(body, envGain(ctx, t, vel, o.decay, 0.002), low);
      // Beater.
      chain(noise(ctx, t, 0.02), filter(ctx, "bandpass", 1500, 1), envGain(ctx, t, 0.3 * vel, 0.015), low);
      return undefined;
    },
  };
}

// ---------- snare ----------

interface OptsSnare {
  tone: number;
  peak: number;
  decay: number;
  room: boolean;
  dust: Dust;
}

function makeSnare(id: string, o: OptsSnare): SoundDef {
  return {
    ...base(id, "Snare", "snare", 45, o.decay + (o.room ? 0.4 : 0.15)),
    play(ctx, out, t, vel) {
      const input = dust(ctx, out, vel, o.dust);
      const toneEnv = envGain(ctx, t, 0.24 * vel, 0.1);
      const a = osc(ctx, "triangle", o.tone, t, 0.15);
      const b = osc(ctx, "triangle", o.tone * 1.74, t, 0.15);
      a.frequency.exponentialRampToValueAtTime(o.tone * 0.84, t + 0.1);
      a.connect(toneEnv);
      b.connect(toneEnv);
      toneEnv.connect(input);

      const p = filter(ctx, "peaking", o.peak, 1);
      p.gain.value = 4;
      chain(
        noise(ctx, t, o.decay + 0.05),
        filter(ctx, "highpass", 1400),
        p,
        envGain(ctx, t, 0.28 * vel, o.decay),
        input,
      );
      if (o.room) {
        chain(
          noise(ctx, t, 0.4),
          filter(ctx, "lowpass", 3000),
          envGain(ctx, t, 0.08 * vel, 0.35, 0.01),
          input,
        );
      }
      return undefined;
    },
  };
}

// ---------- clap ----------

/** The old Klasik clap: three bursts and a tail. */
const clapClassic: SoundDef = {
  ...base("bb.clap.a", "Clap", "clap", 330, 0.4),
  play(ctx, out, t, vel) {
    const input = dust(ctx, out, vel, { cutoff: 9000, drive: 0.2 });
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (const [i, off] of [0, 0.011, 0.023].entries()) {
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime((1.3 - i * 0.15) * vel, t + off + 0.001);
      g.gain.exponentialRampToValueAtTime(0.14 * vel, t + off + 0.01);
    }
    g.gain.setValueAtTime(1.1 * vel, t + 0.034);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    g.gain.setValueAtTime(0, t + 0.301);
    chain(noise(ctx, t, 0.4), filter(ctx, "bandpass", 1150, 1.2), g, input);
    return undefined;
  },
};

const clapSnap: SoundDef = {
  ...makeClap("bb.clap.b", { freq: 2600, spread: 0, tail: 0.07, q: 2.5 }),
  role: "clap",
};

// ---------- hats ----------

interface OptsHat {
  source: "noise" | "metal";
  decay: number;
  highpass: number;
  cutoff: number;
  level: number;
}

const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

function makeHat(id: string, name: string, role: Role, hue: number, o: OptsHat): SoundDef {
  return {
    ...base(id, name, role, hue, o.decay + 0.1),
    choke: "hat",
    play(ctx, out, t, vel) {
      const input = dust(ctx, out, vel, { cutoff: o.cutoff, drive: 0.15 });
      const env = envGain(ctx, t, o.level * vel, o.decay);
      const hp = filter(ctx, "highpass", o.highpass);
      if (o.source === "noise") {
        chain(noise(ctx, t, o.decay + 0.05), hp, env, input);
      } else {
        const sum = ctx.createGain();
        sum.gain.value = 0.35;
        for (const f of METAL) osc(ctx, "square", f, t, o.decay + 0.05).connect(sum);
        chain(sum, filter(ctx, "bandpass", 8000, 0.8), hp, env, input);
      }
      return cuttable(env);
    },
  };
}

// ---------- rim and shaker ----------

const sidestick: SoundDef = {
  ...base("bb.rim.a", "Rim", "perc", 95, 0.15),
  play(ctx, out, t, vel) {
    const input = dust(ctx, out, vel, { cutoff: 7000, drive: 0.3 });
    chain(osc(ctx, "triangle", 900, t, 0.05), envGain(ctx, t, 0.4 * vel, 0.04), input);
    chain(osc(ctx, "sine", 400, t, 0.06), envGain(ctx, t, 0.3 * vel, 0.05), input);
    chain(noise(ctx, t, 0.03), filter(ctx, "bandpass", 2000, 2), envGain(ctx, t, 0.4 * vel, 0.02), input);
    return undefined;
  },
};

const cowbell: SoundDef = {
  ...base("bb.rim.c", "Rim", "perc", 95, 0.4),
  play(ctx, out, t, vel) {
    const input = dust(ctx, out, vel, { cutoff: 6000, drive: 0.2, crush: 0.2 });
    const sum = ctx.createGain();
    sum.gain.value = 0.5;
    osc(ctx, "square", 540, t, 0.35).connect(sum);
    osc(ctx, "square", 800, t, 0.35).connect(sum);
    chain(sum, filter(ctx, "bandpass", 900, 2.5), envGain(ctx, t, 0.5 * vel, 0.3), input);
    return undefined;
  },
};

const shaker: SoundDef = {
  ...base("bb.shaker.a", "Shaker", "shaker", 160, 0.15),
  play(ctx, out, t, vel) {
    const input = dust(ctx, out, vel, { cutoff: 12000, drive: 0.1 });
    // Shaken, not struck: a short swell instead of a click.
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.38 * vel, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    g.gain.setValueAtTime(0, t + 0.081);
    chain(noise(ctx, t, 0.1), filter(ctx, "bandpass", 7000, 1.5), g, input);
    return undefined;
  },
};

const tambourine: SoundDef = {
  ...base("bb.shaker.b", "Shaker", "shaker", 160, 0.3),
  play(ctx, out, t, vel) {
    const input = dust(ctx, out, vel, { cutoff: 13000, drive: 0.1 });
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // Jingles: three quick bursts, then a ring.
    for (const off of [0, 0.012, 0.025]) {
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.4 * vel, t + off + 0.001);
      g.gain.exponentialRampToValueAtTime(0.1 * vel, t + off + 0.01);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
    g.gain.setValueAtTime(0, t + 0.211);
    const hp = filter(ctx, "highpass", 7000);
    chain(noise(ctx, t, 0.25), hp, g, input);
    return undefined;
  },
};

/** Variants per row (first = default). Labels are what the sound menu shows. */
export const BOOMBAP_VARIANTS: Record<string, { label: string; sound: SoundDef }[]> = {
  bass: [
    { label: "filtrirani", sound: makeBass("bb.bass.a", { kind: "filtered", decay: 0.6 }) },
    { label: "kontrabas", sound: makeBass("bb.bass.b", { kind: "upright", decay: 0.45 }) },
    { label: "sub", sound: { ...sub808, name: "Bass", role: "bass", choke: "bass" } },
  ],
  kick: [
    { label: "debeli", sound: makeKick("bb.kick.a", { decay: 0.35, dust: { cutoff: 5000, drive: 0.5 } }) },
    { label: "tvrdi", sound: makeKick("bb.kick.b", { decay: 0.22, dust: { cutoff: 8000, drive: 0.8 } }) },
    {
      label: "prašnjavi",
      sound: makeKick("bb.kick.c", { decay: 0.3, dust: { cutoff: 2800, drive: 0.6, crush: 0.3 } }),
    },
  ],
  snare: [
    {
      label: "debeli",
      sound: makeSnare("bb.snare.a", {
        tone: 190,
        peak: 3000,
        decay: 0.2,
        room: true,
        dust: { cutoff: 9000, drive: 0.35 },
      }),
    },
    {
      label: "oštri",
      sound: makeSnare("bb.snare.b", {
        tone: 230,
        peak: 5000,
        decay: 0.14,
        room: false,
        dust: { cutoff: 12000, drive: 0.45 },
      }),
    },
    {
      label: "prašnjavi",
      sound: makeSnare("bb.snare.c", {
        tone: 200,
        peak: 3000,
        decay: 0.2,
        room: false,
        dust: { cutoff: 4500, drive: 0.5, crush: 0.3 },
      }),
    },
  ],
  clap: [
    { label: "klasik", sound: clapClassic },
    { label: "snap", sound: clapSnap },
  ],
  hat: [
    {
      label: "prašnjavi",
      sound: makeHat("bb.hat.a", "Hat", "hat", 190, {
        source: "noise",
        decay: 0.045,
        highpass: 6000,
        cutoff: 11000,
        level: 0.55,
      }),
    },
    {
      label: "metalni",
      sound: makeHat("bb.hat.b", "Hat", "hat", 190, {
        source: "metal",
        decay: 0.055,
        highpass: 7000,
        cutoff: 13000,
        level: 1.3,
      }),
    },
    {
      label: "šuškavi",
      sound: makeHat("bb.hat.c", "Hat", "hat", 190, {
        source: "noise",
        decay: 0.07,
        highpass: 5000,
        cutoff: 9000,
        level: 0.5,
      }),
    },
  ],
  openhat: [
    {
      label: "otvoreni",
      sound: makeHat("bb.openhat.a", "Open Hat", "openhat", 205, {
        source: "noise",
        decay: 0.3,
        highpass: 5000,
        cutoff: 10000,
        level: 0.3,
      }),
    },
    {
      label: "polu",
      sound: makeHat("bb.openhat.b", "Open Hat", "openhat", 205, {
        source: "noise",
        decay: 0.16,
        highpass: 5000,
        cutoff: 10000,
        level: 0.32,
      }),
    },
    {
      label: "metalni",
      sound: makeHat("bb.openhat.c", "Open Hat", "openhat", 205, {
        source: "metal",
        decay: 0.38,
        highpass: 7000,
        cutoff: 13000,
        level: 1.1,
      }),
    },
  ],
  rim: [
    { label: "sidestick", sound: sidestick },
    { label: "rim", sound: makePerc("bb.rim.b", "Rim", "perc", 95, { kind: "rim" }) },
    { label: "cowbell", sound: cowbell },
  ],
  shaker: [
    { label: "shaker", sound: shaker },
    { label: "tamburin", sound: tambourine },
  ],
};
