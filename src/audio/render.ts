import type { Pattern } from "../model/pattern";
import { STEP_COUNT } from "../model/pattern";
import { stepDuration, swingOffset } from "../model/timing";
import { createMasterBus } from "./bus";
import { SOUNDS } from "./sounds/kit";
import type { VoiceHandle } from "./sounds/types";

/**
 * Schedules `bars` loops of a pattern onto any context (used for offline
 * rendering: tests now, WAV export later).
 */
export function schedulePattern(
  ctx: BaseAudioContext,
  pattern: Pattern,
  bpm: number,
  swing: number,
  bars = 1,
  startAt = 0,
): void {
  const master = createMasterBus(ctx);
  const chokes = new Map<string, VoiceHandle>();
  const outs = new Map<string, GainNode>();
  for (const t of pattern.tracks) {
    const g = ctx.createGain();
    g.gain.value = t.volume;
    g.connect(master);
    outs.set(t.id, g);
  }
  const dur = stepDuration(bpm);
  for (let i = 0; i < bars * STEP_COUNT; i++) {
    const step = i % STEP_COUNT;
    const time = startAt + i * dur + swingOffset(step, bpm, swing);
    for (const t of pattern.tracks) {
      const vel = t.steps[step] ?? 0;
      const sound = SOUNDS[t.sound];
      if (vel <= 0 || t.muted || !sound) continue;
      if (sound.choke) chokes.get(sound.choke)?.stop(time);
      const h = sound.play(ctx, outs.get(t.id)!, time, vel);
      if (sound.choke && h) chokes.set(sound.choke, h);
    }
  }
}

export function patternLength(bpm: number, bars: number): number {
  return stepDuration(bpm) * STEP_COUNT * bars;
}
