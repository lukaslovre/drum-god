import type { Track } from "../model/pattern";
import { emptyNotes, emptyRolls, STEP_COUNT } from "../model/pattern";
import { BOOMBAP_VARIANTS } from "./sounds/boombap";
import { BOOMBAP_LEADS, TRAP_LEADS } from "./sounds/lead";
import { TRAP_VARIANTS } from "./sounds/trap";
import type { SoundDef } from "./sounds/types";

/**
 * A kit = a set of sounds plus the tempo, swing and starting groove that fit them.
 *
 * Groove text: one character per step. x = accent, o = normal, . = soft, - = off.
 * Rolls: { step: hits }. Notes (pitched sounds): { step: semitones }.
 */
export interface Variant {
  label: string;
  sound: SoundDef;
}

export interface KitDef {
  id: string;
  name: string;
  bpm: number;
  swing: number;
  /** One slot per row; each offers variants, the first is the default. */
  slots: Variant[][];
  /** Melody sounds for live playing; the first is the default. */
  leads: Variant[];
  groove: Record<string, string>;
  rolls?: Record<string, Record<number, number>>;
  notes?: Record<string, Record<number, number>>;
}

const TRAP: KitDef = {
  id: "trap",
  name: "Trap",
  bpm: 140,
  swing: 0,
  slots: Object.values(TRAP_VARIANTS),
  leads: TRAP_LEADS,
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

/** 90s boom bap: backbeat on 2 and 4, swung 16ths (MPC 58 %), bassline under the kick. */
const BOOMBAP: KitDef = {
  id: "boombap",
  name: "Boom Bap",
  bpm: 90,
  swing: 0.32,
  slots: Object.values(BOOMBAP_VARIANTS),
  leads: BOOMBAP_LEADS,
  groove: {
    "bb.bass.a": "x------o-o------",
    "bb.kick.a": "x------o-o------",
    "bb.snare.a": "----x--.-.--x---",
    "bb.clap.a": "----------------",
    "bb.hat.a": "x.o.x.o.x.-.x.o.",
    "bb.openhat.a": "----------o-----",
    "bb.rim.a": "----------------",
    "bb.shaker.a": "----------------",
  },
  notes: { "bb.bass.a": { 7: 10, 9: 7 } },
};

export const KITS: KitDef[] = [TRAP, BOOMBAP];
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

/** Rough kind of a sound, so rows can borrow matching sounds from other kits. */
function category(sound: SoundDef): string {
  const byName: Record<string, string> = {
    Kick: "kick",
    "808": "bass",
    Bass: "bass",
    Snare: "snare",
    Clap: "clap",
    Hat: "hat",
    "Open Hat": "openhat",
  };
  return byName[sound.name] ?? "perc";
}

/**
 * Sounds offered for row `index` of a kit: the kit's own variants first,
 * then sounds of the same kind from other kits (labelled with that kit).
 */
export function slotVariants(kitId: string, index: number): Variant[] {
  const kit = kitById(kitId);
  const own = kit.slots[index] ?? [];
  const kind = own[0] ? category(own[0].sound) : "";
  const borrowed = KITS.filter((k) => k.id !== kit.id).flatMap((k) =>
    k.slots
      .flat()
      .filter((v) => category(v.sound) === kind)
      .map((v) => ({
        label: k.slots.some((s) => s.length > 1) ? `${v.label} (${k.name})` : `${v.sound.name} (${k.name})`,
        sound: v.sound,
      })),
  );
  // Two kits can offer the same kind of sound (e.g. two woodblocks): list each label once.
  const seen = new Set(own.map((v) => v.label));
  return [...own, ...borrowed.filter((v) => !seen.has(v.label) && seen.add(v.label))];
}

/** Melody sounds offered with a kit: its own, then the other kits' (labelled with the kit). */
export function leadVariants(kitId: string): Variant[] {
  const kit = kitById(kitId);
  const others = KITS.filter((k) => k.id !== kit.id).flatMap((k) =>
    k.leads.map((v) => ({ label: `${v.label} (${k.name})`, sound: v.sound })),
  );
  return [...kit.leads, ...others];
}

export function kitTracks(kit: KitDef): Track[] {
  return kit.slots
    .map((variants) => variants[0]!.sound)
    .map((sound) => ({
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
