import type { Rng } from "./rng";
import { clamp } from "./timing";

export const STEP_COUNT = 16;

/** Velocity levels a step can have. 0 = off. */
export const VEL_OFF = 0;
export const VEL_SOFT = 0.45;
export const VEL_NORMAL = 0.8;
export const VEL_ACCENT = 1;

/**
 * How an instrument "wants" to be placed. Drives random and mutate so the
 * result sounds like music instead of noise.
 */
export type Role = "kick" | "snare" | "clap" | "hat" | "openhat" | "tom" | "perc" | "fx";

export interface Track {
  id: string;
  sound: string;
  role: Role;
  steps: number[];
  muted: boolean;
  volume: number;
}

export interface Pattern {
  tracks: Track[];
}

/** Probability of a hit on each of the 16 steps, per role. */
export const ROLE_WEIGHTS: Record<Role, number[]> = {
  //       1    e    &    a    2    e    &    a    3    e    &    a    4    e    &    a
  kick: [0.95, 0.02, 0.12, 0.08, 0.1, 0.02, 0.3, 0.12, 0.55, 0.05, 0.4, 0.1, 0.1, 0.05, 0.25, 0.18],
  snare: [0.0, 0.02, 0.02, 0.05, 0.95, 0.03, 0.05, 0.12, 0.02, 0.05, 0.03, 0.1, 0.95, 0.08, 0.1, 0.25],
  clap: [0.0, 0.0, 0.02, 0.02, 0.55, 0.02, 0.02, 0.05, 0.0, 0.02, 0.02, 0.05, 0.55, 0.05, 0.08, 0.1],
  hat: [0.85, 0.35, 0.85, 0.4, 0.85, 0.35, 0.85, 0.45, 0.85, 0.35, 0.85, 0.4, 0.85, 0.35, 0.85, 0.5],
  openhat: [0.0, 0.0, 0.45, 0.02, 0.0, 0.0, 0.4, 0.02, 0.0, 0.0, 0.45, 0.02, 0.0, 0.02, 0.4, 0.08],
  tom: [0.0, 0.0, 0.0, 0.05, 0.0, 0.05, 0.08, 0.05, 0.0, 0.0, 0.05, 0.1, 0.02, 0.15, 0.25, 0.3],
  perc: [0.05, 0.1, 0.25, 0.1, 0.05, 0.15, 0.2, 0.1, 0.05, 0.1, 0.3, 0.15, 0.05, 0.1, 0.2, 0.15],
  fx: [0.1, 0.02, 0.02, 0.05, 0.02, 0.02, 0.08, 0.02, 0.05, 0.02, 0.05, 0.02, 0.02, 0.05, 0.05, 0.12],
};

export function emptySteps(): number[] {
  return new Array<number>(STEP_COUNT).fill(VEL_OFF);
}

export function withTrack(p: Pattern, index: number, fn: (t: Track) => Track): Pattern {
  return { ...p, tracks: p.tracks.map((t, i) => (i === index ? fn(t) : t)) };
}

export function setStep(p: Pattern, track: number, step: number, vel: number): Pattern {
  return withTrack(p, track, (t) => ({
    ...t,
    steps: t.steps.map((v, i) => (i === step ? clamp(vel, 0, 1) : v)),
  }));
}

export function toggleStep(p: Pattern, track: number, step: number): Pattern {
  const cur = p.tracks[track]?.steps[step] ?? 0;
  return setStep(p, track, step, cur > 0 ? VEL_OFF : VEL_NORMAL);
}

/** off -> normal -> accent -> soft -> normal ... (used by shift/right click on an active step) */
export function cycleVelocity(p: Pattern, track: number, step: number): Pattern {
  const cur = p.tracks[track]?.steps[step] ?? 0;
  const next =
    cur === 0 ? VEL_ACCENT : cur >= VEL_ACCENT ? VEL_SOFT : cur <= VEL_SOFT ? VEL_NORMAL : VEL_ACCENT;
  return setStep(p, track, step, next);
}

export function clearPattern(p: Pattern): Pattern {
  return { ...p, tracks: p.tracks.map((t) => ({ ...t, steps: emptySteps() })) };
}

function pickVelocity(rng: Rng, step: number, role: Role): number {
  const onBeat = step % 4 === 0;
  const r = rng();
  if (role === "hat") return onBeat ? (r < 0.5 ? VEL_ACCENT : VEL_NORMAL) : r < 0.5 ? VEL_SOFT : VEL_NORMAL;
  if (onBeat) return r < 0.3 ? VEL_ACCENT : VEL_NORMAL;
  return r < 0.25 ? VEL_SOFT : VEL_NORMAL;
}

/** density: 0 = sparse, 1 = busy. Scales the role weights around their natural shape. */
export function randomSteps(role: Role, rng: Rng, density = 0.5): number[] {
  const weights = ROLE_WEIGHTS[role];
  const scale = 0.35 + density * 1.3;
  return weights.map((w, i) => (rng() < clamp(w * scale, 0, 0.98) ? pickVelocity(rng, i, role) : VEL_OFF));
}

export function randomizeTrack(p: Pattern, index: number, rng: Rng, density = 0.5): Pattern {
  return withTrack(p, index, (t) => ({ ...t, steps: randomSteps(t.role, rng, density) }));
}

export function randomizePattern(p: Pattern, rng: Rng): Pattern {
  // Not every instrument plays in every groove: leaving some out keeps it musical.
  const density = 0.25 + rng() * 0.6;
  const always: Role[] = ["kick", "snare", "hat"];
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      const plays = always.includes(t.role) || rng() < 0.5;
      return { ...t, steps: plays ? randomSteps(t.role, rng, density) : emptySteps() };
    }),
  };
}

/**
 * Small, musical change: flips a few steps, preferring flips that the role
 * "likes" (adding hits on likely steps, removing hits from unlikely ones).
 */
export function mutatePattern(p: Pattern, rng: Rng, amount = 0.5): Pattern {
  const flips = 1 + Math.round(amount * 5);
  let out = p;
  for (let n = 0; n < flips; n++) {
    const ti = Math.floor(rng() * out.tracks.length);
    const track = out.tracks[ti];
    if (!track) continue;
    const weights = ROLE_WEIGHTS[track.role];
    // Try a handful of candidate steps and take the first that passes its weight.
    for (let tries = 0; tries < 8; tries++) {
      const s = Math.floor(rng() * STEP_COUNT);
      const on = (track.steps[s] ?? 0) > 0;
      const w = weights[s] ?? 0;
      const accept = on ? rng() > w : rng() < w + 0.05;
      if (!accept) continue;
      out = setStep(out, ti, s, on ? VEL_OFF : pickVelocity(rng, s, track.role));
      break;
    }
  }
  return out;
}

export function countHits(t: Track): number {
  return t.steps.filter((v) => v > 0).length;
}
