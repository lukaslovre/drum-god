import { clamp } from "./timing";

export const STEP_COUNT = 16;

/** Velocity levels a step can have. 0 = off. */
export const VEL_OFF = 0;
export const VEL_NORMAL = 0.8;

/**
 * What an instrument does in a beat. The generator places each role by its own rules.
 */
export type Role =
  | "kick"
  | "snare"
  | "clap"
  | "hat"
  | "openhat"
  | "tom"
  | "perc"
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
  bass808: [0.95, 0.02, 0.05, 0.2, 0.05, 0.05, 0.4, 0.15, 0.08, 0.05, 0.45, 0.15, 0.05, 0.12, 0.35, 0.15],
  trapkick: [0.95, 0.02, 0.05, 0.15, 0.02, 0.05, 0.3, 0.1, 0.02, 0.05, 0.4, 0.1, 0.02, 0.1, 0.25, 0.1],
  trapsnare: [0, 0, 0, 0, 0, 0, 0, 0, 0.98, 0, 0, 0, 0, 0, 0.05, 0.12],
  trapclap: [0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0.05],
  traphat: [0.95, 0.4, 0.95, 0.4, 0.95, 0.4, 0.95, 0.5, 0.95, 0.4, 0.95, 0.4, 0.95, 0.5, 0.95, 0.6],
  bass: [0.95, 0.02, 0.2, 0.05, 0.02, 0.05, 0.3, 0.25, 0.3, 0.05, 0.45, 0.1, 0.02, 0.1, 0.25, 0.1],
  shaker: [0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 0.85, 0.4, 0.5, 0.4, 0.85, 0.45],
  lead: new Array<number>(16).fill(0),
};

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
