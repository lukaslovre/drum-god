import {
  emptyContent,
  type Pattern,
  ROLE_WEIGHTS,
  SCALE,
  STEP_COUNT,
  type Track,
  type TrackContent,
  withTrack,
} from "./pattern";
import type { Rng } from "./rng";
import { type Group, groupOf, parseLevels, type Style, styleFor } from "./styles";
import { clamp } from "./timing";

/**
 * Beat generator (design: docs/beat-generation.md).
 *
 * Level maps from the style pull hits toward places that work, noise lets
 * unexpected hits through, and a few rules between instruments keep it
 * together: kick on the 1, snare on its anchor, the 808 plays with the kick,
 * open hats replace closed hats, percussion fills the gaps. Everything else
 * is free, on purpose: exploring should turn up surprises.
 */
export interface Knobs {
  /** 0 sparse .. 1 busy. */
  density: number;
  /** How much noise lets unlikely hits through. */
  chaos: number;
  /** Pull toward off-beat steps. */
  syncopation: number;
  /** Rolls, open hats, extra 808. */
  energy: number;
}

export const DEFAULT_KNOBS: Knobs = { density: 0.55, chaos: 0.5, syncopation: 0.3, energy: 0.55 };

/** Share of beats built without any level map, only from role weights and the rules. */
const WILD_CHANCE = 1 / 7;

/** Syncopation pull per step: up on the "e" and "a", a little on the "&", down on the beats. */
const SYNC = Array.from({ length: STEP_COUNT }, (_, i) => (i % 2 === 1 ? 0.15 : i % 4 === 2 ? 0.05 : -0.1));

/** How busy each group is compared to the density knob. */
const DENSITY_SCALE: Record<Group, number> = {
  kick: 1.05,
  bass: 1,
  snare: 0.6,
  clap: 0.5,
  hat: 1.15,
  openhat: 0.7,
  perc: 0.85,
  shaker: 1,
};

const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;

/** Level map for one track: from the style, sometimes a blend of two, or (wild) the role's raw weights. */
function levelsFor(style: Style, group: Group, track: Track, rng: Rng, wild: boolean): number[] {
  const maps = style.maps[group];
  if (wild || !maps?.length) return [...ROLE_WEIGHTS[track.role]];
  const a = parseLevels(pick(rng, maps));
  if (rng() < 0.6) {
    const b = parseLevels(pick(rng, maps));
    const t = rng();
    return a.map((v, i) => v * (1 - t) + b[i]! * t);
  }
  return a;
}

/** Turn levels into velocities: a step plays when level + noise beats the density threshold. */
function place(levels: number[], rng: Rng, knobs: Knobs, group: Group, anchors: number[] = []): number[] {
  const threshold = 1 - clamp(knobs.density * DENSITY_SCALE[group], 0.05, 0.95);
  return levels.map((level, i) => {
    const noise = rng() - 0.5; // always drawn, so one step's result never shifts the others
    if (anchors.includes(i)) return 1;
    const l = level + knobs.chaos * noise * 1.1 + knobs.syncopation * SYNC[i]!;
    if (l <= threshold) return 0;
    // Barely in = a ghost note; strong pull = an accent.
    if (l > 0.95) return 1;
    return l - threshold < 0.12 ? 0.45 : 0.8;
  });
}

/** No more than two kicks in a row: three 16ths in a row smear the low end. */
function breakRuns(steps: number[]): number[] {
  const out = [...steps];
  for (let i = 2; i < out.length; i++) {
    if (out[i]! > 0 && out[i - 1]! > 0 && out[i - 2]! > 0) out[i - 1] = 0;
  }
  return out;
}

/** Keep at most `max` hits, dropping the softest (later ones on ties). */
function limit(steps: number[], max: number): number[] {
  const on = steps.map((v, i) => ({ v, i })).filter((x) => x.v > 0);
  if (on.length <= max) return steps;
  const keep = new Set(
    on
      .sort((a, b) => b.v - a.v || a.i - b.i)
      .slice(0, max)
      .map((x) => x.i),
  );
  return steps.map((v, i) => (keep.has(i) ? v : 0));
}

interface Context {
  kick: boolean[];
  hat: { steps: number[]; rolls: number[] } | null;
}

/** The 808: plays with the kick (maybe one dropped, maybe one extra), notes end the bar with a move. */
function bassFrom(kick: boolean[], style: Style, rng: Rng, knobs: Knobs): TrackContent {
  const c = emptyContent();
  kick.forEach((on, i) => {
    if (on) c.steps[i] = i === 0 ? 1 : 0.8;
  });
  const hits = () => c.steps.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  if (rng() < 0.3) {
    const drop = hits().filter((i) => i !== 0);
    if (drop.length) c.steps[pick(rng, drop)] = 0;
  }
  if (rng() < knobs.energy * 0.6) {
    const after = style.snareAnchor.at(-1) ?? 8;
    const gaps = Array.from({ length: STEP_COUNT }, (_, i) => i).filter((i) => i > after && !kick[i]);
    if (gaps.length) c.steps[pick(rng, gaps)] = 0.8;
  }
  const ending = pick(rng, style.bassEndings);
  const h = hits();
  // The last hits take the ending's notes; with chaos, earlier hits may wander too.
  h.forEach((step, k) => {
    const fromEnd = h.length - 1 - k;
    const e = ending[ending.length - 1 - fromEnd];
    if (step === 0) c.notes[step] = 0;
    else if (e !== undefined) c.notes[step] = e;
    else if (rng() < knobs.chaos * 0.3) c.notes[step] = pick(rng, SCALE.slice(0, 7));
  });
  return c;
}

function hatRolls(steps: number[], style: Style, rng: Rng, knobs: Knobs): number[] {
  const { max: base, sizes, stray } = style.rolls;
  // Chaos allows one more, but a style that rolls once stays at once.
  const max = base + (base > 1 && knobs.chaos > 0.6 ? 1 : 0);
  // The biggest roll (64ths) only at high energy.
  const allowed = sizes.length > 1 && knobs.energy <= 0.7 ? sizes.slice(0, -1) : sizes;
  let count = 0;
  return steps.map((v, i) => {
    const slot = style.rollSlots[i] ?? 0;
    const chance = slot * (0.3 + knobs.energy * 0.6) + knobs.chaos * stray;
    const roll = rng() < chance;
    const size = pick(rng, allowed);
    if (v <= 0 || !roll || count >= max) return 1;
    count++;
    return size;
  });
}

/** Shape velocities by the style's accent map, with a small per-hit variation so it sounds played. */
function accent(steps: number[], style: Style, group: Group, rng: Rng, anchors: number[]): number[] {
  const map = style.accents?.[group];
  if (!map) return steps;
  const levels = parseLevels(map);
  return steps.map((v, i) => {
    const wobble = (rng() - 0.5) * 0.12; // always drawn, like the noise in place()
    if (v <= 0 || anchors.includes(i)) return v;
    return clamp(v * (0.55 + 0.45 * levels[i]!) + wobble, 0.2, 1);
  });
}

/** Content for one track given what's already placed (kick, hats). */
function trackContent(
  track: Track,
  style: Style,
  ctx: Context,
  rng: Rng,
  knobs: Knobs,
  wild: boolean,
): TrackContent {
  const group = groupOf(track.role);
  const c = emptyContent();
  const levels = levelsFor(style, group, track, rng, wild);
  const snareSteps = new Set(style.snareAnchor);
  switch (group) {
    case "snare": {
      c.steps = place(levels, rng, knobs, group, style.snareAnchor);
      const { ghost } = style;
      // Off the backbeat the snare whispers: quiet ghost notes, not extra backbeats.
      if (ghost)
        c.steps = limit(
          c.steps.map((v, i) => (v > 0 && !snareSteps.has(i) ? ghost.velocity : v)),
          style.snareAnchor.length + ghost.max,
        );
      break;
    }
    case "clap":
      c.steps = place(levels, rng, knobs, group, style.snareAnchor).map((v) => v * 0.9);
      break;
    case "kick":
      c.steps = accent(
        breakRuns(
          place(levels, rng, knobs, group, style.kickAnchor).map((v, i) => (snareSteps.has(i) ? 0 : v)),
        ),
        style,
        group,
        rng,
        style.kickAnchor,
      );
      break;
    case "bass":
      return bassFrom(ctx.kick, style, rng, knobs);
    case "hat":
      c.steps = accent(place(levels, rng, knobs, group), style, group, rng, []);
      c.rolls = hatRolls(c.steps, style, rng, knobs);
      break;
    case "shaker":
      // Keeps time: no masks, no limit.
      c.steps = accent(place(levels, rng, knobs, group), style, group, rng, []);
      break;
    case "openhat":
      // At most two, and never where the closed hat rolls.
      c.steps = limit(
        place(levels, rng, knobs, group).map((v, i) => ((ctx.hat?.rolls[i] ?? 1) > 1 ? 0 : v)),
        2,
      );
      break;
    case "perc":
      c.steps = limit(
        place(levels, rng, knobs, group).map((v, i) => (ctx.kick[i] || snareSteps.has(i) ? 0 : v)),
        3,
      );
      break;
  }
  return c;
}

const ORDER: Group[] = ["snare", "clap", "kick", "bass", "hat", "shaker", "openhat", "perc"];
const ALWAYS: Group[] = ["kick", "bass", "snare", "hat"];

const kickOf = (tracks: Track[]): boolean[] =>
  Array.from({ length: STEP_COUNT }, (_, i) =>
    tracks.some((t) => groupOf(t.role) === "kick" && (t.steps[i] ?? 0) > 0),
  );

/** An open hat on a step silences the closed hat there. */
function openReplacesClosed(tracks: Track[]): Track[] {
  const open = Array.from({ length: STEP_COUNT }, (_, i) =>
    tracks.some((t) => groupOf(t.role) === "openhat" && !t.muted && (t.steps[i] ?? 0) > 0),
  );
  return tracks.map((t) =>
    groupOf(t.role) === "hat"
      ? {
          ...t,
          steps: t.steps.map((v, i) => (open[i] ? 0 : v)),
          rolls: t.rolls.map((r, i) => (open[i] ? 1 : r)),
        }
      : t,
  );
}

/** A whole new beat. */
export function generateBeat(p: Pattern, rng: Rng, knobs: Knobs = DEFAULT_KNOBS): Pattern {
  const style = styleFor(p.kit);
  const wild = rng() < WILD_CHANCE;
  const plays = p.tracks.map((t) => {
    const g = groupOf(t.role);
    return ALWAYS.includes(g) || rng() < (style.playChance[g] ?? 0.4);
  });
  // One percussion sound at a time: two at once is what makes a beat sound like a toy box.
  const percs = p.tracks
    .map((t, i) => (plays[i] && groupOf(t.role) === "perc" ? i : -1))
    .filter((i) => i >= 0);
  if (percs.length > 1) {
    const keep = pick(rng, percs);
    for (const i of percs) if (i !== keep) plays[i] = false;
  }
  const contents: (TrackContent | null)[] = p.tracks.map(() => null);
  const ctx: Context = { kick: Array(STEP_COUNT).fill(false), hat: null };
  for (const group of ORDER) {
    p.tracks.forEach((t, i) => {
      if (groupOf(t.role) !== group) return;
      const c = plays[i] ? trackContent(t, style, ctx, rng, knobs, wild) : emptyContent();
      contents[i] = c;
      if (group === "kick") {
        c.steps.forEach((v, s) => {
          if (v > 0) ctx.kick[s] = true;
        });
      }
      if (group === "hat") ctx.hat = { steps: c.steps, rolls: c.rolls };
    });
  }
  const tracks = p.tracks.map((t, i) => stripEuclid({ ...t, ...(contents[i] ?? emptyContent()) }));
  return { ...p, tracks: openReplacesClosed(tracks) };
}

/** Generated rows are not Euclidean layouts; drop stale circle-view parameters. */
function stripEuclid(t: Track): Track {
  const { euclid: _, ...rest } = t;
  return rest;
}

/**
 * New content for one row, fitted to the rest of the current beat.
 * A new kick also gives the 808 a new line, since the 808 follows the kick.
 */
export function generateRow(p: Pattern, index: number, rng: Rng, knobs: Knobs = DEFAULT_KNOBS): Pattern {
  const style = styleFor(p.kit);
  const track = p.tracks[index];
  if (!track) return p;
  const group = groupOf(track.role);
  const hatTrack = p.tracks.find((t) => groupOf(t.role) === "hat");
  const ctx: Context = {
    kick: kickOf(p.tracks),
    hat: hatTrack ? { steps: hatTrack.steps, rolls: hatTrack.rolls } : null,
  };
  let out = withTrack(p, index, (t) =>
    stripEuclid({ ...t, ...trackContent(t, style, ctx, rng, knobs, false) }),
  );
  if (group === "kick") {
    const kick = kickOf(out.tracks);
    out.tracks.forEach((t, i) => {
      if (groupOf(t.role) === "bass")
        out = withTrack(out, i, (b) => stripEuclid({ ...b, ...bassFrom(kick, style, rng, knobs) }));
    });
  }
  return { ...out, tracks: openReplacesClosed(out.tracks) };
}

/** How different two beats are: steps that are on in one and off in the other. */
export function distance(a: Pattern, b: Pattern): number {
  let d = 0;
  a.tracks.forEach((t, i) => {
    t.steps.forEach((v, s) => {
      d += Number(v > 0 !== (b.tracks[i]?.steps[s] ?? 0) > 0);
    });
  });
  return d;
}

/**
 * "Novi beat": make a few candidates and keep the one most unlike the beats
 * heard recently, so repeated presses keep going somewhere new.
 */
export function newBeat(p: Pattern, rng: Rng, recent: Pattern[], candidates = 6): Pattern {
  let best = generateBeat(p, rng);
  let bestScore = -1;
  for (let n = 0; n < candidates; n++) {
    const c = n === 0 ? best : generateBeat(p, rng);
    const score = recent.length ? Math.min(...recent.map((r) => distance(c, r))) : 0;
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}
