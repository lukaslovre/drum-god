import type { Engine } from "../audio/engine";
import { SOUNDS } from "../audio/sounds/kit";
import { randomizeTrack, STEP_COUNT, setStep, VEL_NORMAL, withTrack } from "../model/pattern";
import { createRng } from "../model/rng";
import { clamp } from "../model/timing";
import type { Store } from "../state";
import { h } from "./dom";

const VEL_MIN = 0.15;
/** Pixels of vertical drag for the full velocity range. */
const VEL_DRAG_RANGE = 90;

type Gesture =
  /** Pressed an active pad, not moved yet: release = turn off, drag up/down = velocity, drag sideways = erase. */
  | { kind: "pending"; track: number; step: number; startY: number; startVel: number }
  | { kind: "velocity"; track: number; step: number; startY: number; startVel: number }
  /** Painting along one row: value 0 erases, >0 draws. */
  | { kind: "paint"; track: number; last: number; value: number };

/**
 * Step grid ("view" #1). Reads and writes only the shared pattern,
 * so other views (circle, generator...) can sit next to it later.
 */
export function createGrid(store: Store, engine: Engine): { el: HTMLElement; frame(step: number): void } {
  const leds: HTMLElement[] = [];
  const ledRow = h(
    "div",
    { class: "row leds", "aria-hidden": "true" },
    h("span"),
    h("span"),
    h("div", { class: "steps" }),
  );
  for (let s = 0; s < STEP_COUNT; s++) {
    const led = h("span", { class: `led${s % 4 === 0 ? " beat" : ""}` });
    leds.push(led);
    ledRow.lastElementChild!.append(led);
  }

  const el = h("div", { class: "grid" }, ledRow);
  const cells: HTMLButtonElement[][] = [];
  const rows: HTMLElement[] = [];
  let gesture: Gesture | null = null;
  let lastStep = -1;

  const trackAt = (ti: number) => store.get().pattern.tracks[ti]!;
  const velAt = (ti: number, s: number) => trackAt(ti).steps[s] ?? 0;

  const audition = (ti: number, vel: number) => {
    if (engine.playing || vel <= 0) return;
    const t = trackAt(ti);
    engine.preview(t.sound, t.id, t.volume, vel);
  };

  for (let ti = 0; ti < store.get().pattern.tracks.length; ti++) {
    const sound = SOUNDS[trackAt(ti).sound]!;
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
    const dice = h(
      "button",
      {
        class: "round dice",
        title: `Novi ritam za ${sound.name}`,
        "aria-label": `Novi ritam za ${sound.name}`,
        onclick: () => store.setPattern((p) => randomizeTrack(p, ti, createRng(), 0.3 + Math.random() * 0.5)),
      },
      h("span", { class: "pips" }),
    );
    const steps = h("div", { class: "steps" });
    const rowCells: HTMLButtonElement[] = [];
    for (let s = 0; s < STEP_COUNT; s++) {
      const c = h("button", {
        class: "pad",
        "data-track": ti,
        "data-step": s,
        "aria-label": `${sound.name}, korak ${s + 1}`,
      });
      rowCells.push(c);
      steps.append(c);
    }
    cells.push(rowCells);
    const row = h(
      "div",
      { class: "row", style: `--hue:${sound.hue}` },
      name,
      h("div", { class: "row-btns" }, mute, dice),
      steps,
    );
    rows.push(row);
    el.append(row);
  }

  const padFrom = (e: PointerEvent) => {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!(target instanceof HTMLElement) || !target.classList.contains("pad")) return null;
    return { track: Number(target.dataset.track), step: Number(target.dataset.step) };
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
    if (changed) audition(track, value);
  };

  el.addEventListener("contextmenu", (e) => e.preventDefault());

  el.addEventListener("pointerdown", (e) => {
    const hit = padFrom(e);
    if (!hit || e.button !== 0) return;
    e.preventDefault();
    store.beginGesture();
    const cur = velAt(hit.track, hit.step);
    if (cur > 0) {
      gesture = { kind: "pending", track: hit.track, step: hit.step, startY: e.clientY, startVel: cur };
      return;
    }
    store.setPattern((p) => setStep(p, hit.track, hit.step, VEL_NORMAL), false);
    audition(hit.track, VEL_NORMAL);
    gesture = { kind: "paint", track: hit.track, last: hit.step, value: VEL_NORMAL };
  });

  window.addEventListener("pointermove", (e) => {
    const g = gesture;
    if (!g) return;
    const hit = padFrom(e);
    if (g.kind === "pending") {
      if (hit && hit.track === g.track && hit.step !== g.step) {
        // Dragged sideways off an active pad: erase along the row.
        store.setPattern((p) => setStep(p, g.track, g.step, 0), false);
        gesture = { kind: "paint", track: g.track, last: g.step, value: 0 };
        paintRange(g.track, g.step, hit.step, 0);
        gesture.last = hit.step;
      } else if (Math.abs(e.clientY - g.startY) > 5) {
        gesture = { ...g, kind: "velocity" };
        el.classList.add("adjusting");
      }
      return;
    }
    if (g.kind === "velocity") {
      const v = clamp(g.startVel + (g.startY - e.clientY) / VEL_DRAG_RANGE, VEL_MIN, 1);
      store.setPattern((p) => setStep(p, g.track, g.step, Math.round(v * 20) / 20), false);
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
    if (g?.kind === "pending") store.setPattern((p) => setStep(p, g.track, g.step, 0), false);
    if (g?.kind === "velocity") audition(g.track, velAt(g.track, g.step));
    if (g) store.endGesture();
  });

  const render = () => {
    const { tracks } = store.get().pattern;
    tracks.forEach((t, ti) => {
      rows[ti]!.classList.toggle("muted", t.muted);
      t.steps.forEach((v, s) => {
        const c = cells[ti]![s]!;
        const on = v > 0;
        c.classList.toggle("on", on);
        c.style.setProperty("--v", on ? String(v) : "0");
        c.setAttribute("aria-pressed", String(on));
      });
    });
  };
  store.subscribe(render);
  render();

  return {
    el,
    frame(step: number) {
      if (step === lastStep) return;
      if (lastStep >= 0) leds[lastStep]!.classList.remove("lit");
      if (step >= 0) {
        leds[step]!.classList.add("lit");
        for (const row of cells) {
          const c = row[step]!;
          if (!c.classList.contains("on")) continue;
          // Restart the "struck" animation.
          c.classList.remove("hit");
          void c.offsetWidth;
          c.classList.add("hit");
        }
      }
      lastStep = step;
    },
  };
}
