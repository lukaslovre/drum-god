import { stepHits } from "../model/hits";
import type { Pattern } from "../model/pattern";
import { STEP_COUNT } from "../model/pattern";
import { stepDuration, swingOffset, swungStepLength } from "../model/timing";
import { createMasterBus } from "./bus";
import { isKick, Mixer } from "./mix";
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
  mix = true,
): void {
  const master = createMasterBus(ctx);
  master.gain.value = volume ** 2; // same curve as the live engine
  const chokes = new Map<string, VoiceHandle>();
  const mixer = new Mixer(ctx, master, mix);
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
        if (isKick(sound.role)) mixer.kick(at);
        const h = sound.play(ctx, mixer.out(t.id, sound.role, t.volume), at, hit.velocity, hit.pitch);
        if (sound.choke && h) chokes.set(sound.choke, h);
      }
    }
  }
}

export function patternLength(bpm: number, bars: number): number {
  return stepDuration(bpm) * STEP_COUNT * bars;
}
