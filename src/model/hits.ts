import type { Track } from "./pattern";

export interface Hit {
  /** Seconds after the step's start. */
  offset: number;
  velocity: number;
  pitch: number;
}

/**
 * What one step of a track actually plays. A roll splits the step into
 * equal parts; the hits after the first are a bit softer, like a real roll.
 */
export function stepHits(track: Track, step: number, stepDur: number): Hit[] {
  const vel = track.steps[step] ?? 0;
  if (vel <= 0 || track.muted) return [];
  const roll = Math.max(1, Math.round(track.rolls[step] ?? 1));
  const pitch = track.notes[step] ?? 0;
  return Array.from({ length: roll }, (_, k) => ({
    offset: (k * stepDur) / roll,
    velocity: k === 0 ? vel : vel * 0.8,
    pitch,
  }));
}
