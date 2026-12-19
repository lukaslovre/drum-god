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
/** Steps are laid out in 4 groups of 4 (one per beat); returns the group for step s, creating it if needed. */
function beatGroup(steps: HTMLElement, s: number): HTMLElement {
  const i = Math.floor(s / 4);
  return (steps.children[i] as HTMLElement | undefined) ?? steps.appendChild(h("div", { class: "beat" }));
}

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
    beatGroup(ledRow.lastElementChild as HTMLElement, s).append(led);
  }

  const el = h("div", { class: "grid" }, ledRow);
  const cells: HTMLButtonElement[][] = [];
  const rows: HTMLElement[] = [];
  const mutes: HTMLButtonElement[] = [];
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
    mutes.push(mute);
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
      beatGroup(steps, s).append(c);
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

  // Shows the velocity while dragging it, just above the pad.
  const bubble = h("div", { class: "vel-bubble", "aria-hidden": "true" });
  bubble.hidden = true;
  document.body.append(bubble);
  const showBubble = (track: number, step: number, v: number) => {
    const r = cells[track]![step]!.getBoundingClientRect();
    bubble.textContent = `${Math.round(v * 100)}%`;
    bubble.style.left = `${r.left + r.width / 2}px`;
    bubble.style.top = `${r.top - 8}px`;
    bubble.style.setProperty("--hue", String(SOUNDS[trackAt(track).sound]!.hue));
    bubble.hidden = false;
  };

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

  // Keyboard: Enter toggles the focused pad (a click with detail 0 is a keyboard click),
  // arrow up/down change its velocity.
  const focusedPad = (e: Event) => {
    const t = e.target;
    if (!(t instanceof HTMLElement) || !t.classList.contains("pad")) return null;
    return { track: Number(t.dataset.track), step: Number(t.dataset.step) };
  };
  el.addEventListener("click", (e) => {
    const pad = focusedPad(e);
    if (!pad || e.detail !== 0) return;
    const value = velAt(pad.track, pad.step) > 0 ? 0 : VEL_NORMAL;
    store.setPattern((p) => setStep(p, pad.track, pad.step, value));
    audition(pad.track, value);
  });
  el.addEventListener("keydown", (e) => {
    const pad = focusedPad(e);
    if (!pad || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    const cur = velAt(pad.track, pad.step);
    if (cur <= 0) return;
    e.preventDefault();
    const v = Math.round(clamp(cur + (e.key === "ArrowUp" ? 0.1 : -0.1), VEL_MIN, 1) * 20) / 20;
    store.setPattern((p) => setStep(p, pad.track, pad.step, v));
    audition(pad.track, v);
  });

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
    let g = gesture;
    if (!g) return;
    const hit = padFrom(e);
    if (g.kind === "pending") {
      if (hit && hit.track === g.track && hit.step !== g.step) {
        // Dragged sideways off an active pad: erase along the row.
        const { track, step } = g;
        store.setPattern((p) => setStep(p, track, step, 0), false);
        gesture = { kind: "paint", track, last: hit.step, value: 0 };
        paintRange(track, step, hit.step, 0);
        return;
      }
      if (Math.abs(e.clientY - g.startY) <= 5) return;
      g = { ...g, kind: "velocity" };
      gesture = g;
      el.classList.add("adjusting");
    }
    if (g.kind === "velocity") {
      const { track, step } = g;
      const v = Math.round(clamp(g.startVel + (g.startY - e.clientY) / VEL_DRAG_RANGE, VEL_MIN, 1) * 20) / 20;
      store.setPattern((p) => setStep(p, track, step, v), false);
      showBubble(track, step, v);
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
    if (g?.kind === "pending") store.setPattern((p) => setStep(p, g.track, g.step, 0), false);
    if (g?.kind === "velocity") audition(g.track, velAt(g.track, g.step));
    if (g) store.endGesture();
  });

  const render = () => {
    const { tracks } = store.get().pattern;
    tracks.forEach((t, ti) => {
      rows[ti]!.classList.toggle("muted", t.muted);
      mutes[ti]!.setAttribute("aria-pressed", String(t.muted));
      const name = SOUNDS[t.sound]?.name ?? t.sound;
      t.steps.forEach((v, s) => {
        const c = cells[ti]![s]!;
        const on = v > 0;
        c.classList.toggle("on", on);
        c.style.setProperty("--v", on ? String(v) : "0");
        c.setAttribute("aria-pressed", String(on));
        // State in the name, so the accessibility tree alone shows the whole beat.
        c.setAttribute(
          "aria-label",
          on
            ? `${name}, korak ${s + 1}, upaljeno, ${Math.round(v * 100)}%`
            : `${name}, korak ${s + 1}, ugašeno`,
        );
        c.title = on ? `Jačina ${Math.round(v * 100)}%. Povuci gore ili dolje za promjenu.` : "";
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
