import type { Engine, Position } from "../audio/engine";
import { SOUNDS } from "../audio/sounds/index";
import { applyEuclid, type EuclidParams, matchesEuclid, paramsFor } from "../model/euclid";
import { STEP_COUNT, setStep, VEL_NORMAL } from "../model/pattern";
import type { Store } from "../state";
import { h } from "./dom";
import type { SoundMenu } from "./sound-menu";

const SVG = "http://www.w3.org/2000/svg";
const SIZE = 440;
const C = SIZE / 2;
const OUTER = 200;
const RING_GAP = 22;
const DOT_R = 7;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

const hitCount = (steps: number[]) => steps.filter((v) => v > 0).length;

/** Angle of a step: step 0 at the top, clockwise. */
const angle = (step: number) => (step / STEP_COUNT) * Math.PI * 2 - Math.PI / 2;

/**
 * Circle view ("view" #2): every sound is a ring of 16 dots, the arm is the
 * playhead. On the right, each sound gets Euclidean controls: how many hits,
 * over how many steps, and how far rotated. Edits go to the same pattern as
 * the grid; clicking a dot toggles that step like in the grid.
 */
export function createCircle(
  store: Store,
  engine: Engine,
  menu: SoundMenu,
): { el: HTMLElement; frame(pos: Position): void } {
  const root = svg("svg", {
    viewBox: `0 0 ${SIZE} ${SIZE}`,
    class: "circle-svg",
    role: "group",
    "aria-label": "Krug",
  });
  const ringsG = svg("g", {});
  const arm = svg("line", { x1: C, y1: C, x2: C, y2: C - OUTER - 14, class: "arm" });
  const hub = svg("circle", { cx: C, cy: C, r: 10, class: "hub" });
  arm.style.display = "none";
  root.append(ringsG, arm, hub);

  const controls = h("div", { class: "euclid-list" });
  const el = h("div", { class: "grid circle-view" }, h("div", { class: "circle-wrap" }, root), controls);

  let dots: SVGCircleElement[][] = [];
  let rings: SVGGElement[] = [];
  let ctlRows: { row: HTMLElement; values: Record<keyof EuclidParams, HTMLElement> }[] = [];
  let builtFor = "";
  let lastStep = -1;

  const track = (ti: number) => store.get().pattern.tracks[ti]!;

  const change = (ti: number, key: keyof EuclidParams, delta: number) => {
    const t0 = track(ti);
    // A hand-made row starts from its real hit count, spread over the full bar.
    const cur = matchesEuclid(t0)
      ? paramsFor(t0)
      : { hits: hitCount(t0.steps), length: STEP_COUNT, rotate: 0 };
    const next = { ...cur, [key]: cur[key] + delta };
    next.length = Math.max(1, Math.min(STEP_COUNT, next.length));
    next.hits = Math.max(0, Math.min(next.length, next.hits));
    next.rotate = ((next.rotate % next.length) + next.length) % next.length;
    store.setPattern((p) => applyEuclid(p, ti, next));
    const t = track(ti);
    if (!engine.playing) engine.preview(t.sound, t.id, t.volume);
  };

  const stepper = (ti: number, key: keyof EuclidParams, label: string, title: string) => {
    const value = h("span", { class: "stepper-value" });
    const el = h(
      "div",
      { class: "stepper", title },
      h(
        "button",
        { class: "round", "aria-label": `${label} manje`, onclick: () => change(ti, key, -1) },
        "−",
      ),
      value,
      h("button", { class: "round", "aria-label": `${label} više`, onclick: () => change(ti, key, 1) }, "+"),
    );
    return { el, value };
  };

  const build = () => {
    const { tracks } = store.get().pattern;
    builtFor = tracks.map((t) => t.sound).join("|");
    ringsG.replaceChildren();
    controls.replaceChildren(
      h(
        "div",
        { class: "euclid-row euclid-head", "aria-hidden": "true" },
        h("span"),
        h("span", { title: "Koliko udaraca, raspoređenih što ravnomjernije" }, "Udarci"),
        h("span", { title: "Na koliko koraka se rasporede (uzorak se ponavlja do 16)" }, "Duljina"),
        h("span", { title: "Pomakni cijeli uzorak naprijed" }, "Pomak"),
      ),
    );
    dots = [];
    rings = [];
    ctlRows = [];
    tracks.forEach((t, ti) => {
      const sound = SOUNDS[t.sound]!;
      const r = OUTER - ti * RING_GAP;
      const g = svg("g", { class: "ring", style: `--hue:${sound.hue}` });
      g.append(svg("circle", { cx: C, cy: C, r, class: "ring-line" }));
      const rowDots: SVGCircleElement[] = [];
      for (let s = 0; s < STEP_COUNT; s++) {
        const a = angle(s);
        const d = svg("circle", {
          cx: C + Math.cos(a) * r,
          cy: C + Math.sin(a) * r,
          r: DOT_R,
          class: "dot",
          tabindex: 0,
          role: "button",
          "data-track": ti,
          "data-step": s,
        });
        rowDots.push(d);
        g.append(d);
      }
      dots.push(rowDots);
      rings.push(g);
      ringsG.append(g);

      const hits = stepper(ti, "hits", "Udarci", "Koliko udaraca, raspoređenih što ravnomjernije");
      const length = stepper(
        ti,
        "length",
        "Duljina",
        "Na koliko koraka se rasporede (uzorak se ponavlja do 16)",
      );
      const rotate = stepper(ti, "rotate", "Pomak", "Pomakni cijeli uzorak naprijed");
      const row = h(
        "div",
        { class: "euclid-row", style: `--hue:${sound.hue}` },
        menu.sticker(ti),
        hits.el,
        length.el,
        rotate.el,
      );
      ctlRows.push({ row, values: { hits: hits.value, length: length.value, rotate: rotate.value } });
      controls.append(row);
    });
  };

  // Click a dot: toggle the step (right click erases), same as the grid.
  const dotFrom = (e: Event) => {
    const t = e.target;
    if (!(t instanceof SVGCircleElement) || !t.classList.contains("dot")) return null;
    return { track: Number(t.dataset.track), step: Number(t.dataset.step) };
  };
  const toggle = (ti: number, s: number, erase: boolean) => {
    const on = (track(ti).steps[s] ?? 0) > 0;
    const value = erase || on ? 0 : VEL_NORMAL;
    store.setPattern((p) => setStep(p, ti, s, value));
    const t = track(ti);
    if (value > 0 && !engine.playing) engine.preview(t.sound, t.id, t.volume, value, t.notes[s] ?? 0);
  };
  root.addEventListener("contextmenu", (e) => e.preventDefault());
  root.addEventListener("pointerdown", (e) => {
    const d = dotFrom(e);
    if (!d || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    toggle(d.track, d.step, e.button === 2);
  });
  root.addEventListener("keydown", (e) => {
    const d = dotFrom(e);
    if (!d || (e.key !== "Enter" && e.key !== "Delete" && e.key !== "Backspace")) return;
    e.preventDefault();
    toggle(d.track, d.step, e.key !== "Enter");
  });

  const render = () => {
    const { tracks } = store.get().pattern;
    if (tracks.map((t) => t.sound).join("|") !== builtFor) build();
    tracks.forEach((t, ti) => {
      const name = SOUNDS[t.sound]?.name ?? t.sound;
      rings[ti]!.classList.toggle("muted", t.muted);
      t.steps.forEach((v, s) => {
        const d = dots[ti]![s]!;
        d.classList.toggle("on", v > 0);
        d.style.setProperty("--v", String(v));
        d.setAttribute("aria-label", `${name}, korak ${s + 1}, ${v > 0 ? "upaljeno" : "ugašeno"}`);
      });
      const params = paramsFor(t);
      const ctl = ctlRows[ti]!;
      // Hand-made rows (grid edits, Novi beat, kit grooves) have a real hit count but no
      // length or rotation: those show "–" until a button lays the row out evenly.
      const manual = !matchesEuclid(t);
      ctl.values.hits.textContent = String(manual ? hitCount(t.steps) : params.hits);
      ctl.values.length.textContent = manual ? "–" : String(params.length);
      ctl.values.rotate.textContent = manual ? "–" : String(params.rotate);
      ctl.row.title = manual ? "Složeno ručno. Klik na − ili + ravnomjerno rasporedi udarce." : "";
      ctl.row.classList.toggle("muted", t.muted);
    });
  };
  store.subscribe(render);
  render();

  return {
    el,
    frame({ step }: Position) {
      if (step === lastStep) return;
      arm.style.display = step < 0 ? "none" : "";
      hub.classList.toggle("playing", step >= 0);
      if (step >= 0) {
        const a = angle(step);
        arm.setAttribute("x2", String(C + Math.cos(a) * (OUTER + 14)));
        arm.setAttribute("y2", String(C + Math.sin(a) * (OUTER + 14)));
        for (const row of dots) {
          const d = row[step]!;
          if (!d.classList.contains("on")) continue;
          d.classList.remove("hit");
          void d.getBoundingClientRect();
          d.classList.add("hit");
        }
      }
      lastStep = step;
    },
  };
}
