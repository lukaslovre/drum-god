import type { Track } from "../model/pattern";
import { emptyNotes, emptyRolls, STEP_COUNT } from "../model/pattern";
import { CLASSIC_SOUNDS } from "./sounds/classic";
import { SOUNDS } from "./sounds/index";
import type { SoundDef } from "./sounds/types";

/**
 * A kit = a set of sounds plus the tempo, swing and starting groove that fit them.
 *
 * Groove text: one character per step. x = accent, o = normal, . = soft, - = off.
 * Rolls: { step: hits }. Notes (pitched sounds): { step: semitones }.
 */
export interface KitDef {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  sounds: SoundDef[];
  groove: Record<string, string>;
  rolls?: Record<string, Record<number, number>>;
  notes?: Record<string, Record<number, number>>;
}

const s = (id: string) => SOUNDS[id]!;

const TRAP: KitDef = {
  id: "trap",
  name: "Trap",
  bpm: 140,
  swing: 0,
  sounds: [
    s("trap.808.a"),
    s("trap.kick.a"),
    s("trap.snare.a"),
    s("trap.clap.a"),
    s("trap.hat.a"),
    s("trap.openhat.a"),
    s("trap.rim.a"),
    s("trap.perc.a"),
  ],
  groove: {
    "trap.808.a": "x------o--o-----",
    "trap.kick.a": "x------o--o-----",
    "trap.snare.a": "--------x-------",
    "trap.clap.a": "--------o-------",
    "trap.hat.a": "o.o.o.o.o.o.o.oo",
    "trap.openhat.a": "--------------o-",
    "trap.rim.a": "-----------o----",
    "trap.perc.a": "----------------",
  },
  rolls: { "trap.hat.a": { 6: 2, 12: 3, 15: 4 } },
  notes: { "trap.808.a": { 7: 0, 10: 3 } },
};

const CLASSIC: KitDef = {
  id: "classic",
  name: "Klasik",
  bpm: 96,
  swing: 0.15,
  sounds: CLASSIC_SOUNDS,
  groove: {
    kick: "x---------o-----",
    snare: "----x-------x---",
    clap: "------------o---",
    hat: "o-.-o-.-o-.-o-o.",
    openhat: "--------------o-",
  },
};

export const KITS: KitDef[] = [TRAP, CLASSIC];
export const DEFAULT_KIT = TRAP;

export function kitById(id: string): KitDef {
  return KITS.find((k) => k.id === id) ?? DEFAULT_KIT;
}

const SYMBOL: Record<string, number> = { x: 1, o: 0.8, ".": 0.45, "-": 0 };

export function parseSteps(text: string): number[] {
  return [...text.padEnd(STEP_COUNT, "-").slice(0, STEP_COUNT)].map((c) => SYMBOL[c] ?? 0);
}

function fromMap(base: number[], map: Record<number, number> | undefined): number[] {
  return base.map((v, i) => map?.[i] ?? v);
}

export function kitTracks(kit: KitDef): Track[] {
  return kit.sounds.map((sound) => ({
    id: sound.id,
    sound: sound.id,
    role: sound.role,
    steps: parseSteps(kit.groove[sound.id] ?? ""),
    rolls: fromMap(emptyRolls(), kit.rolls?.[sound.id]),
    notes: fromMap(emptyNotes(), kit.notes?.[sound.id]),
    muted: false,
    volume: 0.9,
  }));
}
