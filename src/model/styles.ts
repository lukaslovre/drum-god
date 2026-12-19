import type { Role } from "./pattern";

/**
 * Style data for the beat generator (see generate.ts and docs/beat-generation.md).
 *
 * A level map gives each of the 16 steps a "pull": how likely a hit is there.
 * They are gravity, not fixed beats: noise, density and chaos decide what plays.
 *   X = 1.0  O = 0.85  o = 0.6  + = 0.4  . = 0.2  - = 0
 */
export type Group = "kick" | "bass" | "snare" | "clap" | "hat" | "openhat" | "perc" | "shaker";

export function groupOf(role: Role): Group {
  switch (role) {
    case "kick":
    case "trapkick":
      return "kick";
    case "bass808":
    case "bass":
      return "bass";
    case "shaker":
      return "shaker";
    case "snare":
    case "trapsnare":
      return "snare";
    case "clap":
    case "trapclap":
      return "clap";
    case "hat":
    case "traphat":
      return "hat";
    case "openhat":
      return "openhat";
    default:
      return "perc";
  }
}

export interface Style {
  /** Steps that always play: the backbone that makes it this style. */
  kickAnchor: number[];
  snareAnchor: number[];
  /** Level maps per group; one (or a blend of two) is picked per beat. */
  maps: Partial<Record<Group, string[]>>;
  /** Steps just before landmarks where hat rolls belong, with their pull. */
  rollSlots: Record<number, number>;
  /** Hat rolls per bar, roll sizes to pick from, and the chance of a roll on a step with no slot. */
  rolls: { max: number; sizes: number[]; stray: number };
  /** Chance each optional group plays at all in a new beat. */
  playChance: Partial<Record<Group, number>>;
  /** 808 note endings (semitones) for the last hits of the bar. */
  bassEndings: number[][];
  /** Snare hits off the anchors are quiet ghost notes (this velocity), at most `max` of them. */
  ghost?: { velocity: number; max: number };
  /** Velocity shape per group (same letters as the maps): vel *= 0.55 + 0.45 * level. */
  accents?: Partial<Record<Group, string>>;
  /** Where the style sounds right. Data for the UI; the kit's bpm/swing are the defaults. */
  tempo: [number, number];
  swing: [number, number];
}

const LEVEL: Record<string, number> = { X: 1, O: 0.85, o: 0.6, "+": 0.4, ".": 0.2, "-": 0 };

export function parseLevels(map: string): number[] {
  return [...map.padEnd(16, "-").slice(0, 16)].map((c) => LEVEL[c] ?? 0);
}

export const TRAP: Style = {
  kickAnchor: [0],
  snareAnchor: [8],
  maps: {
    kick: [
      "X------O--O--+-.",
      "X--O--O---O---+-",
      "X-----O---O--O--",
      "X-O-------O---o-",
      "X------O-O----+-",
      "X---------O-O-+-",
      "X--+---O-+O--+-.",
      "X-----+O--+-O--+",
    ],
    snare: ["--------X-----+.", "--------X------.", "--------X----+--"],
    clap: ["--------X-------", "--------X-----+-"],
    hat: ["X+O+X+O+X+O+X+O+", "X--O--O--O--O---", "XoOoXoOoXoOoXoOo", "X-O-X-O-XoO-X-Oo", "XO-OXO-OXO-OXOOO"],
    openhat: ["------o-------O-", "--------------O-", "------O---------", "--+-------+---O-"],
    perc: ["---+--+----O-+--", "-+---+-----+-+--", "---o------+--+-+", "-----+-+---+---o"],
  },
  rollSlots: { 7: 0.9, 15: 0.9, 6: 0.55, 14: 0.55, 3: 0.4, 11: 0.4 },
  rolls: { max: 3, sizes: [2, 3, 4], stray: 0.08 },
  playChance: { clap: 0.7, openhat: 0.6, perc: 0.55 },
  bassEndings: [
    [0, 0, 7],
    [0, 12, 10],
    [0, 0, 3],
    [0, 7, 5],
    [0, 0, 12],
    [0, 3, 0],
    [0, 10, 7],
    [0, 0, 0],
  ],
  tempo: [130, 160],
  swing: [0, 0.16],
};

/**
 * 90s boom bap (docs/boom-bap.md): full-time backbeat on 2 and 4, kick from
 * the classic breaks, swung 8th/16th hats with accents, quiet ghost snares,
 * a bassline that follows the kick. No trap rolls: one rare drummer's double.
 */
export const BOOM_BAP: Style = {
  kickAnchor: [0],
  snareAnchor: [4, 12],
  maps: {
    kick: [
      "X------OO-----o-", // Impeach the President
      "X-o---o---O--o--", // Funky Drummer
      "Xo-----O--Oo----", // When the Levee Breaks
      "X-------O-O-----", // Cold Sweat
      "X---------O--o--",
      "X-+---O---O-----",
      "X------O-+O---+-",
      "X--o------O--.-+",
      "X-----+---O-----",
    ],
    snare: ["----X-------X---", "----X------.X--.", "----X--+-+-+X--+", "-.--X--+----X-+-"],
    clap: ["----X-------X---", "------------X---", "----X-------X--+"],
    hat: ["X-O-X-O-X-O-X-O-", "X.O.X.O+X.O.X.O+", "XoOoXoOoXoOoXoOo", "X-O-O-OOO---O-O-", "X-O-X-OoX-O-X-Oo"],
    openhat: ["----------o-----", "--------------o-", "-------o-----o--", "------+-------O-"],
    perc: ["---+------+--+--", "-------o------o-", "--+---+---+---+-", "---o-------o---+"],
    shaker: ["o+O+o+O+o+O+o+O+", "--O---O---O---O-", "----X-------X---", "X-O-X-O-X-O-X-O-"],
  },
  rollSlots: { 15: 0.3, 7: 0.15 },
  rolls: { max: 1, sizes: [2], stray: 0 },
  playChance: { clap: 0.35, openhat: 0.5, perc: 0.45, shaker: 0.45 },
  bassEndings: [
    [0, 10, 7],
    [0, 7, 5],
    [0, 3, 5],
    [0, 0, 10],
    [0, 12, 10],
    [0, 5, 3],
    [0, 0, 7],
    [10, 7, 5],
  ],
  ghost: { velocity: 0.3, max: 4 },
  accents: {
    hat: "X.O.X.O.X.O.X.O.",
    shaker: "-.O.-.O.-.O.-.O.",
    kick: "X-O-O-O-O-O-O-O-",
  },
  tempo: [84, 98],
  swing: [0.16, 0.5],
};

/** Styles by kit id. A new genre = a new Style here; kits without one use the simple generator. */
const BY_KIT: Record<string, Style> = { trap: TRAP, boombap: BOOM_BAP };

export function styleFor(kitId: string): Style | null {
  return BY_KIT[kitId] ?? null;
}
