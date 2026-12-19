import { DEFAULT_KIT, kitById } from "./audio/kits";
import { SOUNDS } from "./audio/sounds/index";
import { emptyNotes, emptyRolls, type Pattern, STEP_COUNT, type Track } from "./model/pattern";
import { createKitPattern } from "./model/presets";
import { BPM_MAX, BPM_MIN, clamp } from "./model/timing";

export interface AppState {
  pattern: Pattern;
  bpm: number;
  swing: number;
  /** Master volume 0..1. */
  volume: number;
  /** A fill plays every this many bars (see FILL_CHOICES); 0 = never. */
  fillEvery: number;
  /** Sound the keyboard melody plays. */
  lead: string;
  /** Live notes land on the nearest 16th (see StepClock.snap). */
  snap: boolean;
  /** Room, stereo and ducking (see audio/mix.ts). */
  mix: boolean;
}

type Listener = (s: AppState) => void;

const STORAGE_KEY = "drum-god:v1";
const HISTORY_LIMIT = 100;

/** Tiny store: state + undo/redo of pattern edits + localStorage persistence. */
export class Store {
  private state: AppState;
  private listeners = new Set<Listener>();
  private past: Pattern[] = [];
  private future: Pattern[] = [];
  private saveTimer: number | null = null;

  /** With an `initial` state the store is a scratch copy: it neither loads nor saves. */
  constructor(initial?: AppState) {
    this.persist = !initial;
    this.state = initial ?? loadState() ?? defaultState();
  }

  private readonly persist: boolean;

  get(): AppState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Change the pattern. `undoable: false` for continuous gestures that already pushed history. */
  setPattern(fn: (p: Pattern) => Pattern, undoable = true): void {
    const next = fn(this.state.pattern);
    if (next === this.state.pattern) return;
    if (undoable) {
      this.past.push(this.state.pattern);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
      this.future = [];
    }
    this.update({ pattern: next });
  }

  private gestureStart: Pattern | null = null;

  /** Start of a drag: edits until endGesture() undo as one step (non-undoable setPattern calls). */
  beginGesture(): void {
    this.gestureStart = this.state.pattern;
  }

  endGesture(): void {
    const start = this.gestureStart;
    this.gestureStart = null;
    if (!start || start === this.state.pattern) return;
    this.past.push(start);
    if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = [];
    this.update({});
  }

  undo(): void {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.state.pattern);
    this.update({ pattern: prev });
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.state.pattern);
    this.update({ pattern: next });
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  setBpm(bpm: number): void {
    this.update({ bpm: Math.round(clamp(bpm, BPM_MIN, BPM_MAX)) });
  }

  setSwing(swing: number): void {
    this.update({ swing: clamp(swing, 0, 1) });
  }

  setFillEvery(fillEvery: number): void {
    this.update({ fillEvery });
  }

  setLead(lead: string): void {
    this.update({ lead });
  }

  setMix(mix: boolean): void {
    this.update({ mix });
  }

  setSnap(snap: boolean): void {
    this.update({ snap });
  }

  setVolume(volume: number): void {
    this.update({ volume: clamp(volume, 0, 1) });
  }

  /** Swap the sound of one row; its steps and its role (how random fills it) stay. */
  setSound(trackIndex: number, soundId: string): void {
    this.setPattern((p) => ({
      ...p,
      tracks: p.tracks.map((t, i) => (i === trackIndex ? { ...t, sound: soundId } : t)),
    }));
  }

  /** Switch kit: loads its sounds, starting groove, tempo and swing. Undo brings the old beat back. */
  setKit(kitId: string): void {
    const kit = kitById(kitId);
    this.setPattern(() => createKitPattern(kit.id));
    this.update({ bpm: kit.bpm, swing: kit.swing, lead: kit.leads[0]!.sound.id });
  }

  private update(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (!this.persist || typeof localStorage === "undefined") return;
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {
        /* storage full or blocked: not important */
      }
    }, 300);
  }
}

export function defaultState(): AppState {
  return {
    pattern: createKitPattern(DEFAULT_KIT.id),
    bpm: DEFAULT_KIT.bpm,
    swing: DEFAULT_KIT.swing,
    volume: 0.9,
    lead: DEFAULT_KIT.leads[0]!.sound.id,
    snap: true,
    mix: true,
    fillEvery: 4,
  };
}

const isSteps = (a: unknown): a is number[] =>
  Array.isArray(a) && a.length === STEP_COUNT && a.every((v) => typeof v === "number");

/**
 * Load saved state. Older saves (before kits, rolls and notes) are upgraded;
 * anything unrecognisable starts fresh.
 */
export function parseSavedState(raw: string): AppState | null {
  try {
    const s = JSON.parse(raw) as Partial<AppState> & { pattern?: Partial<Pattern> };
    const tracks = s.pattern?.tracks;
    if (typeof s.bpm !== "number" || typeof s.swing !== "number" || !Array.isArray(tracks)) return null;
    const upgraded: Track[] = [];
    for (const t of tracks as Partial<Track>[]) {
      if (!t.sound || !SOUNDS[t.sound] || !isSteps(t.steps)) return null;
      upgraded.push({
        id: t.id ?? t.sound,
        sound: t.sound,
        role: SOUNDS[t.sound]!.role,
        steps: t.steps,
        rolls: isSteps(t.rolls) ? t.rolls : emptyRolls(),
        notes: isSteps(t.notes) ? t.notes : emptyNotes(),
        muted: Boolean(t.muted),
        volume: typeof t.volume === "number" ? t.volume : 0.9,
        ...(t.euclid && typeof t.euclid.hits === "number" ? { euclid: t.euclid } : {}),
      });
    }
    if (upgraded.length === 0) return null;
    const kit = s.pattern?.kit ?? DEFAULT_KIT.id;
    return {
      pattern: { kit, tracks: upgraded },
      bpm: s.bpm,
      swing: s.swing,
      volume: typeof s.volume === "number" ? s.volume : 0.9,
      fillEvery: typeof s.fillEvery === "number" ? s.fillEvery : 4,
      lead: typeof s.lead === "string" && SOUNDS[s.lead] ? s.lead : kitById(kit).leads[0]!.sound.id,
      snap: typeof s.snap === "boolean" ? s.snap : true,
      mix: typeof s.mix === "boolean" ? s.mix : true,
    };
  } catch {
    return null;
  }
}

function loadState(): AppState | null {
  const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
  return raw ? parseSavedState(raw) : null;
}
