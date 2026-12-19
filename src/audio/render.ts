import { stepHits } from "../model/hits";
import type { Pattern } from "../model/pattern";
import { STEP_COUNT } from "../model/pattern";
import { stepDuration, swingOffset, swungStepLength } from "../model/timing";
import { createMasterBus } from "./bus";
import { SOUNDS } from "./sounds/index";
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
  volume = 0.9,
): void {
  const master = createMasterBus(ctx);
  master.gain.value = volume ** 2; // same curve as the live engine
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
      const sound = SOUNDS[t.sound];
      if (!sound) continue;
      for (const hit of stepHits(t, step, swungStepLength(step, bpm, swing))) {
        const at = time + hit.offset;
        if (sound.choke) chokes.get(sound.choke)?.stop(at);
        const h = sound.play(ctx, outs.get(t.id)!, at, hit.velocity, hit.pitch);
        if (sound.choke && h) chokes.set(sound.choke, h);
      }
    }
  }
}

export function patternLength(bpm: number, bars: number): number {
  return stepDuration(bpm) * STEP_COUNT * bars;
}
