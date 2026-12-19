import { BOOMBAP_VARIANTS } from "./boombap";
import { BOOMBAP_LEADS, TRAP_LEADS } from "./lead";
import { TRAP_VARIANTS } from "./trap";
import type { SoundDef } from "./types";

/** Every sound that exists (all kits, all lab variants), by id. Tests check all of them. */
export const ALL_SOUNDS: SoundDef[] = [
  ...Object.values(BOOMBAP_VARIANTS).flatMap((vs) => vs.map((v) => v.sound)),
  ...[...TRAP_LEADS, ...BOOMBAP_LEADS].map((v) => v.sound),
  ...Object.values(TRAP_VARIANTS).flatMap((vs) => vs.map((v) => v.sound)),
];

export const SOUNDS: Record<string, SoundDef> = Object.fromEntries(ALL_SOUNDS.map((s) => [s.id, s]));
