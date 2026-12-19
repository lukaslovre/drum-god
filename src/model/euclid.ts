import { type Pattern, STEP_COUNT, type Track, VEL_NORMAL, withTrack } from "./pattern";

/**
 * Euclidean rhythms: spread `hits` as evenly as possible over `length` steps,
 * shifted by `rotate`. The length-step cycle repeats until the 16-step bar is
 * full, so a length of 6 gives 6 + 6 + 4.
 */
export interface EuclidParams {
  hits: number;
  length: number;
  rotate: number;
}

export function euclid({ hits, length, rotate }: EuclidParams): boolean[] {
  const n = Math.max(1, Math.min(STEP_COUNT, Math.round(length)));
  const k = Math.max(0, Math.min(n, Math.round(hits)));
  const r = ((Math.round(rotate) % n) + n) % n;
  // Bresenham-style spacing: hit where the running total of k/n crosses an integer.
  const cycle = Array.from({ length: n }, (_, i) => (i * k) % n < k);
  const rotated = cycle.map((_, i) => cycle[(i - r + n) % n]!);
  return Array.from({ length: STEP_COUNT }, (_, i) => rotated[i % n]!);
}

/** Best guess of parameters for a track that has none stored: its hit count over 16. */
export function paramsFor(t: Track): EuclidParams {
  return t.euclid ?? { hits: t.steps.filter((v) => v > 0).length, length: STEP_COUNT, rotate: 0 };
}

/** Does the track's beat still equal its Euclidean parameters (not edited by hand since)? */
export function matchesEuclid(t: Track): boolean {
  const want = euclid(paramsFor(t));
  return t.steps.every((v, i) => v > 0 === want[i]);
}

/**
 * Lay a track out from Euclidean parameters. Hits that stay keep their
 * velocity, roll and note; new hits are normal; removed hits lose their roll.
 */
export function applyEuclid(p: Pattern, index: number, params: EuclidParams): Pattern {
  const on = euclid(params);
  return withTrack(p, index, (t) => ({
    ...t,
    euclid: { ...params },
    steps: t.steps.map((v, i) => (on[i] ? (v > 0 ? v : VEL_NORMAL) : 0)),
    rolls: t.rolls.map((r, i) => (on[i] ? r : 1)),
  }));
}
