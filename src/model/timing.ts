/** One step is a 16th note. */
export function stepDuration(bpm: number): number {
  return 60 / bpm / 4;
}

/**
 * Swing pushes every second 16th later.
 * swing 0 = straight, 1 = the off-step lands at 75% of the pair (heavy shuffle).
 */
export function swingOffset(stepIndex: number, bpm: number, swing: number): number {
  if (stepIndex % 2 === 0) return 0;
  return clamp(swing, 0, 1) * 0.5 * stepDuration(bpm);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export const BPM_MIN = 60;
export const BPM_MAX = 200;
