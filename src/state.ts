import { SOUNDS } from "./audio/sounds/kit";
import type { Pattern } from "./model/pattern";
import { createDefaultPattern } from "./model/presets";
import { BPM_MAX, BPM_MIN, clamp } from "./model/timing";

export interface AppState {
  pattern: Pattern;
  bpm: number;
  swing: number;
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

  constructor(initial?: AppState) {
    this.state = initial ?? loadState() ?? defaultState();
  }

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

  private update(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (typeof localStorage === "undefined") return;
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
  return { pattern: createDefaultPattern(), bpm: 96, swing: 0.15 };
}

/** Load saved state, but only if it still matches the current kit; otherwise start fresh. */
function loadState(): AppState | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return null;
    const s = JSON.parse(raw) as AppState;
    const fresh = createDefaultPattern();
    const ok =
      typeof s.bpm === "number" &&
      typeof s.swing === "number" &&
      Array.isArray(s.pattern?.tracks) &&
      s.pattern.tracks.length === fresh.tracks.length &&
      s.pattern.tracks.every((t) => SOUNDS[t.sound] && Array.isArray(t.steps) && t.steps.length === 16);
    return ok ? s : null;
  } catch {
    return null;
  }
}
