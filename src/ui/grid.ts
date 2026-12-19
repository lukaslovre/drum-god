import type { Engine, Position } from "../audio/engine";
import { SOUNDS } from "../audio/sounds/index";
import { noteName } from "../audio/sounds/trap";
import { FILL_CHOICES, FILL_START } from "../model/fill";
import {
  nextRoll,
  randomizeTrack,
  SCALE,
  STEP_COUNT,
  setNote,
  setRoll,
  setStep,
  VEL_NORMAL,
  withTrack,
} from "../model/pattern";
import { createRng } from "../model/rng";
import { clamp } from "../model/timing";
import type { Store } from "../state";
import { h } from "./dom";

const VEL_MIN = 0.15;
/** Pixels of vertical drag for the full velocity range. */
const VEL_DRAG_RANGE = 90;
/** Pixels of vertical drag per scale note (pitched sounds). */
const NOTE_DRAG_STEP = 16;

type Drag = { track: number; step: number; startY: number; start: number };
type Gesture =
  /** Pressed an active pad, not moved yet: release = turn off, drag up/down = adjust, sideways = erase. */
  | ({ kind: "pending" } & Drag)
  /** Vertical drag on an active pad: velocity, or note for pitched sounds. */
  | ({ kind: "adjust" } & Drag)
  /** Painting along one row: value 0 erases, >0 draws. */
  | { kind: "paint"; track: number; last: number; value: number };

/** Steps are laid out in 4 groups of 4 (one per beat); returns the group for step s, creating it if needed. */
function beatGroup(steps: HTMLElement, s: number): HTMLElement {
  const i = Math.floor(s / 4);
  return (steps.children[i] as HTMLElement | undefined) ?? steps.appendChild(h("div", { class: "beat" }));
}

/** Note label: the 808 root is F1, so semitone 0 = "F1", 12 = "F2". */
function noteLabel(semitones: number): string {
  return `${noteName(semitones)}${1 + Math.floor((semitones + 5) / 12)}`;
}

/** Index of the scale note closest to `semitones`. */
function scaleIndex(semitones: number): number {
  let best = 0;
  SCALE.forEach((n, i) => {
    if (Math.abs(n - semitones) < Math.abs(SCALE[best]! - semitones)) best = i;
  });
  return best;
}

/**
 * Step grid ("view" #1). Reads and writes only the shared pattern,
 * so other views (circle, generator...) can sit next to it later.
 * Rows are rebuilt when the kit (the set of sounds) changes.
 */
export function createGrid(store: Store, engine: Engine): { el: HTMLElement; frame(pos: Position): void } {
  const leds: HTMLElement[] = [];
  const ledRow = h(
    "div",
    { class: "row leds", "aria-hidden": "true" },
    h("span"),
    h("span", { class: "bars", title: "Taktovi: zadnji u nizu svira fill" }),
    h("div", { class: "steps" }),
  );
  for (let s = 0; s < STEP_COUNT; s++) {
    const led = h("span", { class: "led" });
    leds.push(led);
    beatGroup(ledRow.lastElementChild as HTMLElement, s).append(led);
  }

  const rowsEl = h("div", { class: "rows" });
  const el = h("div", { class: "grid" }, ledRow, rowsEl);
  let cells: HTMLButtonElement[][] = [];
  let rows: HTMLElement[] = [];
  let mutes: HTMLButtonElement[] = [];
  let builtFor = "";
  let gesture: Gesture | null = null;
  let lastStep = -1;
  let lastBar = -1;
  let barDots: HTMLElement[] = [];
  let dotsFor = -1;
  const barsEl = ledRow.children[1] as HTMLElement;

  // Fill frequency: click cycles off -> every 8 -> 4 -> 2 bars.
  const fillLabel = (every: number) => (every === 0 ? "isklj." : `svaki ${every}.`);
  const fillButton = h("button", {
    class: "fill-button",
    title: "Koliko često svira fill (varijacija zadnje dobe). Klikni za promjenu.",
    onclick: () => {
      const i = FILL_CHOICES.indexOf(store.get().fillEvery as (typeof FILL_CHOICES)[number]);
      store.setFillEvery(FILL_CHOICES[(i + 1) % FILL_CHOICES.length]!);
    },
  });
  ledRow.firstElementChild!.append(fillButton);
  const renderFillButton = () => {
    const every = store.get().fillEvery;
    fillButton.replaceChildren(h("span", { class: "dd-label" }, "Fill"), h("b", {}, fillLabel(every)));
    fillButton.setAttribute("aria-label", `Fill: ${every === 0 ? "isključen" : `svaki ${every}. takt`}`);
  };
  store.subscribe(renderFillButton);
  renderFillButton();

  /** One dot per bar of the fill cycle; the last one (the fill bar) is marked. */
  const renderBars = (every: number, bar: number) => {
    if (every !== dotsFor) {
      dotsFor = every;
      barDots = Array.from({ length: every }, (_, i) =>
        h("span", { class: `bar-dot${i === every - 1 ? " fill" : ""}` }),
      );
      barsEl.replaceChildren(...barDots);
    }
    barDots.forEach((d, i) => {
      d.classList.toggle("lit", bar >= 0 && i === bar % every);
    });
  };

  const trackAt = (ti: number) => store.get().pattern.tracks[ti]!;
  const soundAt = (ti: number) => SOUNDS[trackAt(ti).sound]!;
  const isPitched = (ti: number) => Boolean(soundAt(ti).pitched);
  const velAt = (ti: number, s: number) => trackAt(ti).steps[s] ?? 0;

  const audition = (ti: number, vel: number, step?: number) => {
    if (engine.playing || vel <= 0) return;
    const t = trackAt(ti);
    engine.preview(t.sound, t.id, t.volume, vel, step === undefined ? 0 : (t.notes[step] ?? 0));
  };

  const build = () => {
    const { tracks } = store.get().pattern;
    builtFor = tracks.map((t) => t.sound).join("|");
    rowsEl.replaceChildren();
    cells = [];
    rows = [];
    mutes = [];
    tracks.forEach((track, ti) => {
      const sound = SOUNDS[track.sound]!;
      const name = h(
        "button",
        {
          class: "sticker",
          title: `Preslušaj ${sound.name}`,
          onpointerdown: () => {
            const t = trackAt(ti);
            engine.preview(t.sound, t.id, t.volume);
          },
        },
        sound.name,
      );
      const mute = h(
        "button",
        {
          class: "round mute",
          title: "Utišaj",
          "aria-label": `Utišaj ${sound.name}`,
          onclick: () => store.setPattern((p) => withTrack(p, ti, (t) => ({ ...t, muted: !t.muted }))),
        },
        "M",
      );
      mutes.push(mute);
      const dice = h(
        "button",
        {
          class: "round dice",
          title: `Novi ritam za ${sound.name}`,
          "aria-label": `Novi ritam za ${sound.name}`,
          onclick: () =>
            store.setPattern((p) => randomizeTrack(p, ti, createRng(), 0.3 + Math.random() * 0.5)),
        },
        h("span", { class: "pips" }),
      );
      const steps = h("div", { class: "steps" });
      const rowCells: HTMLButtonElement[] = [];
      for (let s = 0; s < STEP_COUNT; s++) {
        const c = h(
          "button",
          { class: "pad", "data-track": ti, "data-step": s },
          h("span", { class: "note" }),
          h("span", { class: "roll", "aria-hidden": "true" }),
        );
        rowCells.push(c);
        beatGroup(steps, s).append(c);
      }
      cells.push(rowCells);
      const row = h(
        "div",
        { class: `row${sound.pitched ? " pitched" : ""}`, style: `--hue:${sound.hue}` },
        name,
        h("div", { class: "row-btns" }, mute, dice),
        steps,
      );
      rows.push(row);
      rowsEl.append(row);
    });
  };

  // Shows the value while dragging (velocity % or note), just above the pad.
  const bubble = h("div", { class: "vel-bubble", "aria-hidden": "true" });
  bubble.hidden = true;
  document.body.append(bubble);
  const showBubble = (track: number, step: number, text: string) => {
    const r = cells[track]![step]!.getBoundingClientRect();
    bubble.textContent = text;
    bubble.style.left = `${r.left + r.width / 2}px`;
    bubble.style.top = `${r.top - 8}px`;
    bubble.style.setProperty("--hue", String(soundAt(track).hue));
    bubble.hidden = false;
  };

  const padFrom = (e: PointerEvent) => {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const pad = target instanceof HTMLElement ? target.closest<HTMLElement>(".pad") : null;
    if (!pad) return null;
    return { track: Number(pad.dataset.track), step: Number(pad.dataset.step) };
  };

  /** Set every step from `from` (exclusive) to `to` (inclusive) on a row. */
  const paintRange = (track: number, from: number, to: number, value: number) => {
    const dir = to > from ? 1 : -1;
    let changed = false;
    for (let s = from + dir; s !== to + dir; s += dir) {
      if (velAt(track, s) > 0 === value > 0) continue;
      store.setPattern((p) => setStep(p, track, s, value), false);
      changed = true;
    }
    if (changed) audition(track, value, to);
  };

  /** Velocity (or note) for a vertical drag of `dy` pixels up from where it started. */
  const adjust = (g: Drag, dy: number, undoable: boolean) => {
    const { track, step } = g;
    if (isPitched(track)) {
      const idx = clamp(scaleIndex(g.start) + Math.round(dy / NOTE_DRAG_STEP), 0, SCALE.length - 1);
      const note = SCALE[idx]!;
      if (note !== (trackAt(track).notes[step] ?? 0)) {
        store.setPattern((p) => setNote(p, track, step, note), undoable);
        audition(track, velAt(track, step), step);
      }
      return noteLabel(note);
    }
    const v = Math.round(clamp(g.start + dy / VEL_DRAG_RANGE, VEL_MIN, 1) * 20) / 20;
    store.setPattern((p) => setStep(p, track, step, v), undoable);
    return `${Math.round(v * 100)}%`;
  };

  el.addEventListener("contextmenu", (e) => e.preventDefault());

  // Keyboard: Enter toggles the focused pad (a click with detail 0 is a keyboard click),
  // arrow up/down change velocity (or note), keys 1-4 set the roll.
  const focusedPad = (e: Event) => {
    const t = e.target;
    if (!(t instanceof HTMLElement) || !t.classList.contains("pad")) return null;
    return { track: Number(t.dataset.track), step: Number(t.dataset.step) };
  };
  el.addEventListener("click", (e) => {
    const pad = focusedPad(e);
    if (!pad || e.detail !== 0) return;
    // Same as the mouse: an off pad turns on, an on pad steps through its rolls.
    if (velAt(pad.track, pad.step) > 0) cycleRoll(pad.track, pad.step);
    else {
      store.setPattern((p) => setStep(p, pad.track, pad.step, VEL_NORMAL));
      audition(pad.track, VEL_NORMAL, pad.step);
    }
  });
  el.addEventListener("keydown", (e) => {
    const pad = focusedPad(e);
    if (!pad || velAt(pad.track, pad.step) <= 0) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      store.setPattern((p) => setStep(p, pad.track, pad.step, 0));
      return;
    }
    if (["1", "2", "3", "4"].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      store.setPattern((p) => setRoll(p, pad.track, pad.step, Number(e.key)));
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const dir = e.key === "ArrowUp" ? 1 : -1;
    const t = trackAt(pad.track);
    const start = isPitched(pad.track) ? (t.notes[pad.step] ?? 0) : velAt(pad.track, pad.step);
    adjust({ ...pad, startY: 0, start }, dir * (isPitched(pad.track) ? NOTE_DRAG_STEP : 9), true);
    if (!isPitched(pad.track)) audition(pad.track, velAt(pad.track, pad.step), pad.step);
  });

  /** Click on an active pad: 1 -> 2 -> 3 -> 4 -> 1 hits per step. */
  const cycleRoll = (track: number, step: number) => {
    store.setPattern((p) => setRoll(p, track, step, nextRoll(trackAt(track).rolls[step] ?? 1)));
  };

  el.addEventListener("pointerdown", (e) => {
    const hit = padFrom(e);
    if (!hit || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    store.beginGesture();
    // Right button erases, like in FL Studio; dragging keeps erasing along the row.
    if (e.button === 2) {
      store.setPattern((p) => setStep(p, hit.track, hit.step, 0), false);
      gesture = { kind: "paint", track: hit.track, last: hit.step, value: 0 };
      return;
    }
    const cur = velAt(hit.track, hit.step);
    if (cur > 0) {
      const start = isPitched(hit.track) ? (trackAt(hit.track).notes[hit.step] ?? 0) : cur;
      gesture = { kind: "pending", track: hit.track, step: hit.step, startY: e.clientY, start };
      return;
    }
    store.setPattern((p) => setStep(p, hit.track, hit.step, VEL_NORMAL), false);
    audition(hit.track, VEL_NORMAL, hit.step);
    gesture = { kind: "paint", track: hit.track, last: hit.step, value: VEL_NORMAL };
  });

  window.addEventListener("pointermove", (e) => {
    let g = gesture;
    if (!g) return;
    const hit = padFrom(e);
    if (g.kind === "pending") {
      if (hit && hit.track === g.track && hit.step !== g.step) {
        // Dragged sideways off an active pad: draw along the row.
        const { track, step } = g;
        gesture = { kind: "paint", track, last: hit.step, value: VEL_NORMAL };
        paintRange(track, step, hit.step, VEL_NORMAL);
        return;
      }
      if (Math.abs(e.clientY - g.startY) <= 5) return;
      g = { ...g, kind: "adjust" };
      gesture = g;
      el.classList.add("adjusting");
    }
    if (g.kind === "adjust") {
      showBubble(g.track, g.step, adjust(g, g.startY - e.clientY, false));
      return;
    }
    if (!hit || hit.track !== g.track || hit.step === g.last) return;
    paintRange(g.track, g.last, hit.step, g.value);
    g.last = hit.step;
  });

  window.addEventListener("pointerup", () => {
    const g = gesture;
    gesture = null;
    el.classList.remove("adjusting");
    bubble.hidden = true;
    if (g?.kind === "pending")
      store.setPattern(
        (p) => setRoll(p, g.track, g.step, nextRoll(trackAt(g.track).rolls[g.step] ?? 1)),
        false,
      );
    if (g?.kind === "adjust" && !isPitched(g.track)) audition(g.track, velAt(g.track, g.step), g.step);
    if (g) store.endGesture();
  });

  const render = () => {
    const { tracks } = store.get().pattern;
    if (tracks.map((t) => t.sound).join("|") !== builtFor) build();
    tracks.forEach((t, ti) => {
      rows[ti]!.classList.toggle("muted", t.muted);
      mutes[ti]!.setAttribute("aria-pressed", String(t.muted));
      mutes[ti]!.title = t.muted ? "Uključi zvuk" : "Utišaj";
      const sound = SOUNDS[t.sound];
      const name = sound?.name ?? t.sound;
      t.steps.forEach((v, s) => {
        const c = cells[ti]![s]!;
        const on = v > 0;
        const roll = on ? (t.rolls[s] ?? 1) : 1;
        const note = sound?.pitched && on ? noteLabel(t.notes[s] ?? 0) : "";
        c.classList.toggle("on", on);
        c.classList.toggle("rolled", roll > 1);
        // The 808 is a bass: one brightness, the label shows the note.
        c.style.setProperty("--v", on ? String(sound?.pitched ? 0.75 : v) : "0");
        c.style.setProperty("--r", String(roll));
        (c.firstElementChild as HTMLElement).textContent = note;
        (c.lastElementChild as HTMLElement).textContent = `×${roll}`;
        c.setAttribute("aria-pressed", String(on));
        // State in the name, so the accessibility tree alone shows the whole beat.
        const parts = [name, `korak ${s + 1}`, on ? "upaljeno" : "ugašeno"];
        if (on) parts.push(note || `${Math.round(v * 100)}%`);
        if (roll > 1) parts.push(`roll ${roll}`);
        c.setAttribute("aria-label", parts.join(", "));
        c.title = !on
          ? ""
          : sound?.pitched
            ? `Ton ${note}. Povuci gore/dolje za ton, klikni za roll, desni klik briše.`
            : `Jačina ${Math.round(v * 100)}%. Povuci gore/dolje za jačinu, klikni za roll, desni klik briše.`;
      });
    });
  };
  store.subscribe(render);
  render();

  return {
    el,
    frame({ step, bar, fill }: Position) {
      const every = store.get().fillEvery;
      if (bar !== lastBar || every !== dotsFor || step < 0) {
        renderBars(every, step < 0 ? -1 : bar);
        lastBar = step < 0 ? -1 : bar;
      }
      if (step === lastStep) return;
      ledRow.classList.toggle("filling", fill && step >= FILL_START);
      if (lastStep >= 0) leds[lastStep]!.classList.remove("lit");
      if (step >= 0) {
        leds[step]!.classList.add("lit");
        // During a fill, its extra hits flash on empty pads too.
        const fillTracks = fill && step >= FILL_START ? engine.currentFill()?.tracks : undefined;
        cells.forEach((row, ti) => {
          const c = row[step]!;
          const ghost = !c.classList.contains("on") && (fillTracks?.[ti]?.steps[step] ?? 0) > 0;
          if (!c.classList.contains("on") && !ghost) return;
          // Restart the "struck" animation.
          c.classList.remove("hit", "ghost");
          void c.offsetWidth;
          c.classList.add(ghost ? "ghost" : "hit");
        });
      }
      lastStep = step;
    },
  };
}
