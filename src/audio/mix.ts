import type { Role } from "../model/pattern";
import { groupOf } from "../model/styles";

/**
 * The mix: what turns dry sounds into something like a finished track.
 * - Room: a short reverb on snares, claps, percussion and the melody.
 * - Stereo: hats and percussion sit a little left or right; kick, 808, snare stay centre.
 * - Ducking: the 808/bass dips for a moment on every kick, so the kick punches through.
 * With the mix off every track goes straight to the master, as before.
 * Shared by live playback and offline rendering, so tests hear what the user hears.
 */

interface Place {
  /** -1 left .. 1 right. */
  pan: number;
  /** Reverb send, 0..1. */
  room: number;
}

const DRY: Place = { pan: 0, room: 0 };

function placeFor(role: Role): Place {
  if (role === "lead") return { pan: 0, room: 0.35 };
  switch (groupOf(role)) {
    case "snare":
      return { pan: 0, room: 0.22 };
    case "clap":
      return { pan: 0.05, room: 0.3 };
    case "hat":
      return { pan: 0.18, room: 0.05 };
    case "openhat":
      return { pan: -0.15, room: 0.12 };
    case "perc":
      return { pan: role === "tom" ? -0.3 : 0.3, room: 0.25 };
    case "shaker":
      return { pan: 0.35, room: 0.12 };
    default:
      return DRY;
  }
}

const isLow = (role: Role) => role === "bass808" || role === "bass";

/** Decaying stereo noise: a small, dark room. Made once per context, no sample files. */
function roomImpulse(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 1.3;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let seed = 777 + ch * 1013;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const t = i / ctx.sampleRate;
      data[i] = ((seed / 0x7fffffff) * 2 - 1) * Math.exp(-t / 0.3);
    }
  }
  return buf;
}

interface Strip {
  volume: GainNode;
  duck: GainNode;
  pan: StereoPannerNode;
  send: GainNode;
  role: Role;
}

export class Mixer {
  private strips = new Map<string, Strip>();
  private room: GainNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly master: AudioNode,
    public enabled = true,
  ) {
    // Low cut before the room keeps the reverb from muddying the low end; high cut keeps it dark.
    const input = ctx.createGain();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 300;
    const conv = ctx.createConvolver();
    conv.buffer = roomImpulse(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 6000;
    const ret = ctx.createGain();
    ret.gain.value = 0.5;
    input.connect(hp);
    hp.connect(conv);
    conv.connect(lp);
    lp.connect(ret);
    ret.connect(master);
    this.room = input;
  }

  /** The node a track's sounds play into. Placement follows the sound's role and the toggle. */
  out(trackId: string, role: Role, volume: number): AudioNode {
    let s = this.strips.get(trackId);
    if (!s) {
      const ctx = this.ctx;
      s = {
        volume: ctx.createGain(),
        duck: ctx.createGain(),
        pan: ctx.createStereoPanner(),
        send: ctx.createGain(),
        role,
      };
      s.volume.connect(s.duck);
      s.duck.connect(s.pan);
      s.pan.connect(this.master);
      s.pan.connect(s.send);
      s.send.connect(this.room);
      this.strips.set(trackId, s);
    }
    s.role = role;
    s.volume.gain.value = volume;
    const place = this.enabled ? placeFor(role) : DRY;
    s.pan.pan.value = place.pan;
    s.send.gain.value = place.room;
    return s.volume;
  }

  /** A kick at `time`: the 808/bass dips and comes back, so both are heard. */
  kick(time: number): void {
    if (!this.enabled) return;
    for (const s of this.strips.values()) {
      if (!isLow(s.role)) continue;
      s.duck.gain.setTargetAtTime(0.45, time, 0.004);
      s.duck.gain.setTargetAtTime(1, time + 0.05, 0.05);
    }
  }
}

export const isKick = (role: Role) => groupOf(role) === "kick";
