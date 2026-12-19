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
export type Role =
  | "kick"
  | "snare"
  | "clap"
  | "hat"
  | "openhat"
  | "tom"
  | "perc"
  | "fx"
  // Trap: half-time snare/clap on beat 3, busy hats, 808 that follows the kick.
  | "bass808"
  | "trapkick"
  | "trapsnare"
  | "trapclap"
  | "traphat"
  // Boom bap: pitched bassline that follows the kick, and a shaker that keeps time.
  | "bass"
  | "shaker"
  // Melody played live from the keyboard; never a row, never generated.
  | "lead";

/** How many quick hits one step can play (a "roll"): 1 = normal, 2 = 32nds, 3 = triplets, 4 = 64ths. */
export const ROLL_CHOICES = [1, 2, 3, 4] as const;

/** Semitones above the root a pitched sound (808) may play: minor pentatonic, so any choice fits. */
export const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19];

export interface Track {
  id: string;
  sound: string;
  role: Role;
  /** Velocity per step, 0 = off. */
  steps: number[];
  /** Hits per step (see ROLL_CHOICES). */
  rolls: number[];
  /** Semitones per step, used by pitched sounds. */
  notes: number[];
  muted: boolean;
  volume: number;
  /** Last Euclidean layout set in the circle view (see euclid.ts), if any. */
  euclid?: { hits: number; length: number; rotate: number };
}

export interface Pattern {
  kit: string;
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
  bass808: [0.95, 0.02, 0.05, 0.2, 0.05, 0.05, 0.4, 0.15, 0.08, 0.05, 0.45, 0.15, 0.05, 0.12, 0.35, 0.15],
  trapkick: [0.95, 0.02, 0.05, 0.15, 0.02, 0.05, 0.3, 0.1, 0.02, 0.05, 0.4, 0.1, 0.02, 0.1, 0.25, 0.1],
  trapsnare: [0, 0, 0, 0, 0, 0, 0, 0, 0.98, 0, 0, 0, 0, 0, 0.05, 0.12],
  trapclap: [0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0.05],
  traphat: [0.95, 0.4, 0.95, 0.4, 0.95, 0.4, 0.95, 0.5, 0.95, 0.4, 0.95, 0.4, 0.95, 0.5, 0.95, 0.6],
  bass: [0.95, 0.02, 0.2, 0.05, 0.02, 0.05, 0.3, 0.25, 0.3, 0.05, 0.45, 0.1, 0.02, 0.1, 0.25, 0.1],
  shaker: [0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 0.85, 0.45],
  lead: new Array<number>(16).fill(0),
};

/** Chance that a hit gets a roll when generated, per role. */
const ROLL_CHANCE: Partial<Record<Role, number>> = { traphat: 0.18, hat: 0.05, trapsnare: 0.0, perc: 0.08 };

export function pitchedRole(role: Role): boolean {
  return role === "bass808" || role === "bass";
}

export function emptySteps(): number[] {
  return new Array<number>(STEP_COUNT).fill(VEL_OFF);
}

export function emptyRolls(): number[] {
  return new Array<number>(STEP_COUNT).fill(1);
}

export function emptyNotes(): number[] {
  return new Array<number>(STEP_COUNT).fill(0);
}

export function withTrack(p: Pattern, index: number, fn: (t: Track) => Track): Pattern {
  return { ...p, tracks: p.tracks.map((t, i) => (i === index ? fn(t) : t)) };
}

const replaceAt = (arr: number[], i: number, v: number) => arr.map((x, j) => (j === i ? v : x));

/** Turning a step off also clears its roll, so it comes back as a plain hit. */
export function setStep(p: Pattern, track: number, step: number, vel: number): Pattern {
  return withTrack(p, track, (t) => ({
    ...t,
    steps: replaceAt(t.steps, step, clamp(vel, 0, 1)),
    rolls: vel > 0 ? t.rolls : replaceAt(t.rolls, step, 1),
  }));
}

export function setRoll(p: Pattern, track: number, step: number, roll: number): Pattern {
  return withTrack(p, track, (t) => ({ ...t, rolls: replaceAt(t.rolls, step, roll) }));
}

/** Next roll value: 1 -> 2 -> 3 -> 4 -> 1. */
export function nextRoll(roll: number): number {
  const i = ROLL_CHOICES.indexOf(roll as (typeof ROLL_CHOICES)[number]);
  return ROLL_CHOICES[(i + 1) % ROLL_CHOICES.length]!;
}

export function setNote(p: Pattern, track: number, step: number, note: number): Pattern {
  return withTrack(p, track, (t) => ({ ...t, notes: replaceAt(t.notes, step, note) }));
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
  return { ...p, tracks: p.tracks.map((t) => ({ ...t, ...emptyContent() })) };
}

export interface TrackContent {
  steps: number[];
  rolls: number[];
  notes: number[];
}

export function emptyContent(): TrackContent {
  return { steps: emptySteps(), rolls: emptyRolls(), notes: emptyNotes() };
}

function pickVelocity(rng: Rng, step: number, role: Role): number {
  const onBeat = step % 4 === 0;
  const r = rng();
  if (role === "hat" || role === "traphat")
    return onBeat ? (r < 0.5 ? VEL_ACCENT : VEL_NORMAL) : r < 0.5 ? VEL_SOFT : VEL_NORMAL;
  if (onBeat) return r < 0.3 ? VEL_ACCENT : VEL_NORMAL;
  return r < 0.25 ? VEL_SOFT : VEL_NORMAL;
}

/** density: 0 = sparse, 1 = busy. Scales the role weights around their natural shape. */
export function randomSteps(role: Role, rng: Rng, density = 0.5): number[] {
  const weights = ROLE_WEIGHTS[role];
  const scale = 0.35 + density * 1.3;
  return weights.map((w, i) => (rng() < clamp(w * scale, 0, 0.98) ? pickVelocity(rng, i, role) : VEL_OFF));
}

/** A pitch for a pitched hit: mostly the root, sometimes another note of the scale. */
function pickNote(rng: Rng): number {
  const r = rng();
  if (r < 0.55) return 0;
  if (r < 0.7) return 12;
  return SCALE[1 + Math.floor(rng() * 4)]!;
}

export function randomContent(role: Role, rng: Rng, density = 0.5): TrackContent {
  const steps = randomSteps(role, rng, density);
  const rollChance = ROLL_CHANCE[role] ?? 0;
  const rolls = steps.map((v) => (v > 0 && rng() < rollChance ? 2 + Math.floor(rng() * 3) : 1));
  const notes = pitchedRole(role) ? steps.map((v) => (v > 0 ? pickNote(rng) : 0)) : emptyNotes();
  return { steps, rolls, notes };
}

export function randomizeTrack(p: Pattern, index: number, rng: Rng, density = 0.5): Pattern {
  return withTrack(p, index, (t) => ({ ...t, ...randomContent(t.role, rng, density) }));
}

export function randomizePattern(p: Pattern, rng: Rng): Pattern {
  // Not every instrument plays in every groove: leaving some out keeps it musical.
  const density = 0.25 + rng() * 0.6;
  const always: Role[] = ["kick", "snare", "hat", "bass808", "bass", "trapsnare", "traphat"];
  return {
    ...p,
    tracks: p.tracks.map((t) => {
      const plays = always.includes(t.role) || rng() < 0.5;
      return { ...t, ...(plays ? randomContent(t.role, rng, density) : emptyContent()) };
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
      if (!on && pitchedRole(track.role)) out = setNote(out, ti, s, pickNote(rng));
      break;
    }
  }
  return out;
}

export function countHits(t: Track): number {
  return t.steps.filter((v) => v > 0).length;
}
