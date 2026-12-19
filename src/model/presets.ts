import { KIT } from "../audio/sounds/kit";
import type { Pattern } from "./pattern";

/** Starting groove, written as text so it's easy to read and tweak. x = accent, o = normal, . = soft, - = off */
const DEFAULT_GROOVE: Record<string, string> = {
  kick:    "x---------o-----",
  snare:   "----x-------x---",
  clap:    "------------o---",
  hat:     "o-.-o-.-o-.-o-o.",
  openhat: "--------------o-",
  tom:     "----------------",
  cowbell: "----------------",
  zap:     "----------------",
};

const SYMBOL: Record<string, number> = { x: 1, o: 0.8, ".": 0.45, "-": 0 };

export function parseSteps(s: string): number[] {
  return [...s.padEnd(16, "-").slice(0, 16)].map((c) => SYMBOL[c] ?? 0);
}

export function createDefaultPattern(): Pattern {
  return {
    tracks: KIT.map((sound) => ({
      id: sound.id,
      sound: sound.id,
      role: sound.role,
      steps: parseSteps(DEFAULT_GROOVE[sound.id] ?? ""),
      muted: false,
      volume: 0.9,
    })),
  };
}
