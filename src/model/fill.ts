import { type Pattern, pitchedRole, type Role, STEP_COUNT, type Track } from "./pattern";
import type { Rng } from "./rng";

/** Fills change only the last beat of the bar (steps 13-16), leading into the next "1". */
export const FILL_START = 12;

/** How often a fill plays, in bars. 0 = never. */
export const FILL_CHOICES = [0, 8, 4, 2] as const;

type Move = (t: Track, rng: Rng) => Track | null;

const isSnare = (r: Role) => r === "snare" || r === "trapsnare" || r === "clap" || r === "trapclap";
const isHat = (r: Role) => r === "hat" || r === "traphat";
const isLow = (r: Role) => r === "kick" || r === "trapkick" || r === "bass808" || r === "bass";
const isTom = (r: Role) => r === "tom" || r === "perc";

function edit(t: Track, fn: (steps: number[], rolls: number[], notes: number[]) => void): Track {
  const steps = [...t.steps];
  const rolls = [...t.rolls];
  const notes = [...t.notes];
  fn(steps, rolls, notes);
  return { ...t, steps, rolls, notes };
}

/** Snare build-up: every 16th of the last beat, getting louder; the last ones roll. */
const snareRoll: Move = (t, rng) =>
  isSnare(t.role)
    ? edit(t, (s, r) => {
        const fast = rng() < 0.5;
        [0.5, 0.65, 0.8, 1].forEach((v, i) => {
          s[FILL_START + i] = v;
          r[FILL_START + i] = fast && i >= 2 ? 2 + i - 2 : 1;
        });
      })
    : null;

/** Hat roll: the last beat turns into fast rolls (the classic trap "trrrr"). */
const hatRoll: Move = (t, rng) =>
  isHat(t.role)
    ? edit(t, (s, r) => {
        const pattern = rng() < 0.5 ? [2, 3, 4, 4] : [3, 3, 4, 4];
        pattern.forEach((roll, i) => {
          s[FILL_START + i] = 0.6 + i * 0.12;
          r[FILL_START + i] = roll;
        });
      })
    : null;

/** Drop: kick and bass go silent for the last beat, so the next "1" hits harder. */
const drop: Move = (t) =>
  isLow(t.role)
    ? edit(t, (s, r) => {
        for (let i = FILL_START; i < STEP_COUNT; i++) {
          s[i] = 0;
          r[i] = 1;
        }
      })
    : null;

/** Tom run: four hits across the last beat, falling in loudness. */
const tomRun: Move = (t) =>
  isTom(t.role)
    ? edit(t, (s, r) => {
        [1, 0.85, 0.7, 0.85].forEach((v, i) => {
          s[FILL_START + i] = v;
          r[FILL_START + i] = 1;
        });
      })
    : null;

/** 808 slide: climbs up the scale on the last beat. */
const bassRise: Move = (t) =>
  pitchedRole(t.role)
    ? edit(t, (s, r, n) => {
        [0, 3, 7, 12].forEach((note, i) => {
          s[FILL_START + i] = 0.8;
          r[FILL_START + i] = 1;
          n[FILL_START + i] = note;
        });
      })
    : null;

/** Moves that work together; a fill picks one of these combinations. */
const COMBOS: Move[][] = [
  [snareRoll],
  [hatRoll, drop],
  [snareRoll, drop],
  [tomRun, drop],
  [hatRoll, bassRise],
  [hatRoll],
];

/**
 * A fill version of the pattern: same as the beat for steps 1-12, then a
 * variation on the last beat. Combos that do nothing for this kit are skipped.
 */
export function makeFill(p: Pattern, rng: Rng): Pattern {
  const usable = COMBOS.map((moves) => moves.filter((m) => p.tracks.some((t) => m(t, rng) !== null))).filter(
    (moves) => moves.length > 0,
  );
  const combo = usable[Math.floor(rng() * usable.length)] ?? [];
  let tracks = p.tracks;
  for (const move of combo) tracks = tracks.map((t) => (t.muted ? t : (move(t, rng) ?? t)));
  return { ...p, tracks };
}

/** Is `bar` (0-based, counting from play) a fill bar? The last bar of every group of `every`. */
export function isFillBar(bar: number, every: number): boolean {
  return every > 0 && bar % every === every - 1;
}
