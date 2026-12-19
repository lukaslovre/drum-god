import { FILL_START, isFillBar, makeFill } from "../model/fill";
import { stepHits } from "../model/hits";
import type { Pattern } from "../model/pattern";
import { createRng } from "../model/rng";
import { swungStepLength } from "../model/timing";
import { createMasterBus } from "./bus";
import { StepClock } from "./clock";
import { SOUNDS } from "./sounds/index";
import type { VoiceHandle } from "./sounds/types";

export interface EngineSource {
  pattern(): Pattern;
  bpm(): number;
  swing(): number;
  /** Master volume 0..1. */
  volume(): number;
  /** A fill plays every this many bars; 0 = never. */
  fillEvery(): number;
}

/** Where playback is, as heard: step, bar since play, and whether this bar is a fill. */
export interface Position {
  step: number;
  bar: number;
  fill: boolean;
}

const STOPPED: Position = { step: -1, bar: 0, fill: false };

/** Plays a pattern through Web Audio. UI asks `currentStep()` each frame for the playhead. */
export class Engine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private trackGains = new Map<string, GainNode>();
  private chokes = new Map<string, VoiceHandle>();
  private clock: StepClock;
  private timer: number | null = null;
  private visualQueue: (Position & { time: number })[] = [];
  private shown: Position = STOPPED;
  /** The fill version of the beat for the current fill bar (made when the fill starts). */
  private fill: Pattern | null = null;

  constructor(private readonly src: EngineSource) {
    this.clock = new StepClock(src.bpm, src.swing);
  }

  get playing(): boolean {
    return this.timer !== null;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: "interactive" });
      this.ctx = ctx;
      this.master = createMasterBus(ctx);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  private trackOut(trackId: string, volume: number): GainNode {
    const ctx = this.ensureContext();
    let g = this.trackGains.get(trackId);
    if (!g) {
      g = ctx.createGain();
      g.connect(this.master!);
      this.trackGains.set(trackId, g);
    }
    g.gain.value = volume;
    return g;
  }

  /** Play one sound right now (clicking a track name, or painting a step). */
  preview(soundId: string, trackId: string, volume: number, velocity = 0.8, pitch = 0): void {
    const ctx = this.ensureContext();
    this.applyVolume();
    this.trigger(soundId, trackId, volume, ctx.currentTime + 0.005, velocity, pitch);
  }

  /** A live melody note. With `snap` and the beat playing, it lands on the nearest 16th. */
  playNote(soundId: string, pitch: number, snap: boolean, velocity = 0.85): void {
    const ctx = this.ensureContext();
    this.applyVolume();
    const now = ctx.currentTime + 0.005;
    const heard = ctx.currentTime - (ctx.outputLatency || 0);
    const time = this.playing && snap ? this.clock.snap(heard, now) : now;
    this.trigger(soundId, "lead", 0.8, time, velocity, pitch);
  }

  private applyVolume(): void {
    if (!this.ctx || !this.master) return;
    // Squared so the knob feels even: half-way sounds about half as loud.
    const target = this.src.volume() ** 2;
    if (Math.abs(this.master.gain.value - target) > 0.001) {
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
  }

  private trigger(
    soundId: string,
    trackId: string,
    volume: number,
    time: number,
    velocity: number,
    pitch: number,
  ): void {
    const sound = SOUNDS[soundId];
    if (!sound || !this.ctx) return;
    if (sound.choke) this.chokes.get(sound.choke)?.stop(time);
    const handle = sound.play(this.ctx, this.trackOut(trackId, volume), time, velocity, pitch);
    if (sound.choke && handle) this.chokes.set(sound.choke, handle);
  }

  start(): void {
    if (this.playing) return;
    const ctx = this.ensureContext();
    this.clock.start(ctx.currentTime);
    this.visualQueue = [];
    const tick = () => {
      const live = this.src.pattern();
      const bpm = this.src.bpm();
      const swing = this.src.swing();
      this.applyVolume();
      for (const { step, bar, time } of this.clock.pump(ctx.currentTime)) {
        const fillBar = isFillBar(bar, this.src.fillEvery());
        // Made from the live beat at the moment the fill starts, so recent edits are in it.
        if (fillBar && step === FILL_START) this.fill = makeFill(live, createRng());
        if (step === 0) this.fill = null;
        const pattern = fillBar && step >= FILL_START && this.fill ? this.fill : live;
        for (const t of pattern.tracks) {
          for (const hit of stepHits(t, step, swungStepLength(step, bpm, swing))) {
            this.trigger(t.sound, t.id, t.volume, time + hit.offset, hit.velocity, hit.pitch);
          }
        }
        this.visualQueue.push({ step, bar, fill: fillBar, time });
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.visualQueue = [];
    this.shown = STOPPED;
    this.fill = null;
  }

  /** What is audible now (accounts for lookahead); step -1 when stopped. */
  position(): Position {
    if (!this.ctx || !this.playing) return STOPPED;
    // A step scheduled at T reaches the speakers at T + outputLatency.
    const now = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    while (this.visualQueue.length && this.visualQueue[0]!.time <= now) {
      const { step, bar, fill } = this.visualQueue.shift()!;
      this.shown = { step, bar, fill };
    }
    return this.shown;
  }

  /** The fill being played (or about to be), for the UI to show its extra hits. */
  currentFill(): Pattern | null {
    return this.fill;
  }

  currentStep(): number {
    return this.position().step;
  }
}
