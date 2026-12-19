import type { Engine } from "../audio/engine";
import { SOUNDS } from "../audio/sounds/kit";
import { cycleVelocity, randomizeTrack, STEP_COUNT, setStep, VEL_NORMAL, withTrack } from "../model/pattern";
import { createRng } from "../model/rng";
import type { Store } from "../state";
import { h } from "./dom";

/**
 * Classic step grid ("view" #1). Reads and writes only the shared pattern,
 * so other views (circle, generator...) can sit next to it later.
 */
export function createGrid(store: Store, engine: Engine): { el: HTMLElement; frame(step: number): void } {
  const el = h("div", { class: "grid", oncontextmenu: (e: Event) => e.preventDefault() });
  const cells: HTMLButtonElement[][] = [];
  const rows: HTMLElement[] = [];
  let paint: { value: number; track: number; last: number } | null = null;
  let lastStep = -1;

  const rowFor = (ti: number) => {
    const track = store.get().pattern.tracks[ti]!;
    const sound = SOUNDS[track.sound]!;
    const name = h(
      "button",
      {
        class: "track-name",
        title: "Klikni za preslušavanje",
        onpointerdown: () => {
          const t = store.get().pattern.tracks[ti]!;
          engine.preview(t.sound, t.id, t.volume);
        },
      },
      sound.name,
    );
    const mute = h(
      "button",
      {
        class: "track-btn mute",
        title: "Mute",
        onclick: () => store.setPattern((p) => withTrack(p, ti, (t) => ({ ...t, muted: !t.muted }))),
      },
      "M",
    );
    const dice = h(
      "button",
      {
        class: "track-btn dice",
        title: "Novi ritam samo za ovaj zvuk",
        onclick: () => store.setPattern((p) => randomizeTrack(p, ti, createRng(), 0.3 + Math.random() * 0.5)),
      },
      "⚄",
    );
    const steps = h("div", { class: "steps" });
    const rowCells: HTMLButtonElement[] = [];
    for (let s = 0; s < STEP_COUNT; s++) {
      const c = h("button", {
        class: `cell${Math.floor(s / 4) % 2 === 1 ? " alt" : ""}`,
        "data-track": ti,
        "data-step": s,
        "aria-label": `${sound.name} korak ${s + 1}`,
      });
      rowCells.push(c);
      steps.append(c);
    }
    cells.push(rowCells);
    const row = h("div", { class: "row", style: `--hue:${sound.hue}` }, name, mute, dice, steps);
    rows.push(row);
    return row;
  };

  for (let i = 0; i < store.get().pattern.tracks.length; i++) el.append(rowFor(i));

  const cellFrom = (e: PointerEvent) => {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!(target instanceof HTMLElement) || !target.classList.contains("cell")) return null;
    return { track: Number(target.dataset.track), step: Number(target.dataset.step) };
  };

  const audition = (ti: number, vel: number) => {
    if (engine.playing || vel <= 0) return;
    const t = store.get().pattern.tracks[ti]!;
    engine.preview(t.sound, t.id, t.volume, vel);
  };

  el.addEventListener("pointerdown", (e) => {
    const hit = cellFrom(e);
    if (!hit) return;
    e.preventDefault();
    const cur = store.get().pattern.tracks[hit.track]!.steps[hit.step]!;
    if (e.button === 2 || e.shiftKey) {
      // Accent / soft cycle, no drag.
      store.setPattern((p) => cycleVelocity(p, hit.track, hit.step));
      audition(hit.track, store.get().pattern.tracks[hit.track]!.steps[hit.step]!);
      return;
    }
    const value = cur > 0 ? 0 : VEL_NORMAL;
    paint = { value, track: hit.track, last: hit.step };
    store.checkpoint();
    store.setPattern((p) => setStep(p, hit.track, hit.step, value), false);
    audition(hit.track, value);
  });

  window.addEventListener("pointermove", (e) => {
    if (!paint) return;
    const hit = cellFrom(e);
    // Painting stays on the row you started in, so a sloppy drag doesn't smear across sounds.
    if (!hit || hit.track !== paint.track || hit.step === paint.last) return;
    // Fast drags skip cells between pointer events: fill everything we passed over.
    const { value, track, last } = paint;
    const dir = hit.step > last ? 1 : -1;
    let changed = false;
    for (let s = last + dir; s !== hit.step + dir; s += dir) {
      const cur = store.get().pattern.tracks[track]!.steps[s]!;
      if (cur > 0 === value > 0) continue;
      store.setPattern((p) => setStep(p, track, s, value), false);
      changed = true;
    }
    paint.last = hit.step;
    if (changed) audition(track, value);
  });

  window.addEventListener("pointerup", () => (paint = null));

  const render = () => {
    const { tracks } = store.get().pattern;
    tracks.forEach((t, ti) => {
      rows[ti]!.classList.toggle("muted", t.muted);
      t.steps.forEach((v, s) => {
        const c = cells[ti]![s]!;
        const level = v <= 0 ? "" : v >= 1 ? "accent" : v <= 0.5 ? "soft" : "on";
        if (c.dataset.level !== level) {
          c.dataset.level = level;
          if (level) c.style.setProperty("--v", String(v));
        }
      });
    });
  };
  store.subscribe(render);
  render();

  return {
    el,
    frame(step: number) {
      if (step === lastStep) return;
      for (const row of cells) {
        if (lastStep >= 0) row[lastStep]!.classList.remove("now");
        if (step >= 0) {
          const c = row[step]!;
          c.classList.add("now");
          if (c.dataset.level) {
            // Restart the hit-flash animation.
            c.classList.remove("hit");
            void c.offsetWidth;
            c.classList.add("hit");
          }
        }
      }
      lastStep = step;
    },
  };
}
