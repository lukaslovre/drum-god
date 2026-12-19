import type { Pattern } from "../model/pattern";
import { createMasterBus } from "./bus";
import { StepClock } from "./clock";
import { SOUNDS } from "./sounds/kit";
import type { VoiceHandle } from "./sounds/types";

export interface EngineSource {
  pattern(): Pattern;
  bpm(): number;
  swing(): number;
}

/** Plays a pattern through Web Audio. UI asks `currentStep()` each frame for the playhead. */
export class Engine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private trackGains = new Map<string, GainNode>();
  private chokes = new Map<string, VoiceHandle>();
  private clock: StepClock;
  private timer: number | null = null;
  private visualQueue: { step: number; time: number }[] = [];
  private shownStep = -1;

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
  preview(soundId: string, trackId: string, volume: number, velocity = 0.8): void {
    const ctx = this.ensureContext();
    this.trigger(soundId, trackId, volume, ctx.currentTime + 0.005, velocity);
  }

  private trigger(soundId: string, trackId: string, volume: number, time: number, velocity: number): void {
    const sound = SOUNDS[soundId];
    if (!sound || !this.ctx) return;
    if (sound.choke) this.chokes.get(sound.choke)?.stop(time);
    const handle = sound.play(this.ctx, this.trackOut(trackId, volume), time, velocity);
    if (sound.choke && handle) this.chokes.set(sound.choke, handle);
  }

  start(): void {
    if (this.playing) return;
    const ctx = this.ensureContext();
    this.clock.start(ctx.currentTime);
    this.visualQueue = [];
    const tick = () => {
      const pattern = this.src.pattern();
      for (const { step, time } of this.clock.pump(ctx.currentTime)) {
        for (const t of pattern.tracks) {
          const vel = t.steps[step] ?? 0;
          if (vel > 0 && !t.muted) this.trigger(t.sound, t.id, t.volume, time, vel);
        }
        this.visualQueue.push({ step, time });
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.visualQueue = [];
    this.shownStep = -1;
  }

  /** Step currently audible (accounts for lookahead), or -1 when stopped. */
  currentStep(): number {
    if (!this.ctx || !this.playing) return -1;
    // A step scheduled at T reaches the speakers at T + outputLatency.
    const now = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    while (this.visualQueue.length && this.visualQueue[0]!.time <= now) {
      this.shownStep = this.visualQueue.shift()!.step;
    }
    return this.shownStep;
  }
}
