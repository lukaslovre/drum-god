import type { Role } from "./pattern";

/**
 * Style data for the beat generator (see generate.ts and docs/beat-generation.md).
 *
 * A level map gives each of the 16 steps a "pull": how likely a hit is there.
 * They are gravity, not fixed beats: noise, density and chaos decide what plays.
 *   X = 1.0  O = 0.85  o = 0.6  + = 0.4  . = 0.2  - = 0
 */
export type Group = "kick" | "bass" | "snare" | "clap" | "hat" | "openhat" | "perc";

export function groupOf(role: Role): Group {
  switch (role) {
    case "kick":
    case "trapkick":
      return "kick";
    case "bass808":
      return "bass";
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
  /** Chance each optional group plays at all in a new beat. */
  playChance: Partial<Record<Group, number>>;
  /** 808 note endings (semitones) for the last hits of the bar. */
  bassEndings: number[][];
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
};

/** Styles by kit id. A new genre = a new Style here; kits without one use the simple generator. */
const BY_KIT: Record<string, Style> = { trap: TRAP };

export function styleFor(kitId: string): Style | null {
  return BY_KIT[kitId] ?? null;
}
