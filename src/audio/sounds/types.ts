import type { Role } from "../../model/pattern";

/** Handle returned by a voice so it can be cut short (e.g. closed hat chokes open hat). */
export interface VoiceHandle {
  stop(time: number): void;
}

export type VoiceFn = (
  ctx: BaseAudioContext,
  out: AudioNode,
  time: number,
  velocity: number,
  /** Semitones from the sound's root; only pitched sounds use it. */
  pitch: number,
) => VoiceHandle | undefined;

export interface SoundDef {
  id: string;
  name: string;
  role: Role;
  /** Hue (0-360) for the UI. */
  hue: number;
  /** Sounds in the same choke group cut each other off. */
  choke?: string;
  /** Responds to `pitch` (the 808): the grid edits its notes instead of velocity. */
  pitched?: boolean;
  /** Octave of the root F, for note labels (808: 1). */
  octave?: number;
  /** Rough length in seconds, used by tests to know how long to render. */
  length: number;
  play: VoiceFn;
}
