import type { Engine } from "../audio/engine";
import { clearPattern, mutatePattern, randomizePattern } from "../model/pattern";
import { createRng } from "../model/rng";
import { BPM_MAX, BPM_MIN } from "../model/timing";
import type { Store } from "../state";
import { h } from "./dom";

export interface Transport {
  el: HTMLElement;
  togglePlay(): void;
  random(): void;
  mutate(): void;
}

export function createTransport(store: Store, engine: Engine): Transport {
  const play = h("button", { class: "play", title: "Play / Stop (Space)" });
  const setPlayIcon = () => {
    play.classList.toggle("playing", engine.playing);
    play.setAttribute("aria-label", engine.playing ? "Stop" : "Play");
  };
  const togglePlay = () => {
    if (engine.playing) engine.stop();
    else engine.start();
    setPlayIcon();
  };
  play.addEventListener("click", togglePlay);
  setPlayIcon();

  // BPM: drag up/down on the number, scroll, or use the arrows.
  const bpmValue = h("span", { class: "value" });
  const bpm = h(
    "div",
    { class: "knob bpm", title: "Tempo: povuci gore/dolje ili scrollaj" },
    h("button", { class: "nudge", onclick: () => store.setBpm(store.get().bpm - 2) }, "−"),
    h("div", { class: "readout" }, bpmValue, h("span", { class: "label" }, "BPM")),
    h("button", { class: "nudge", onclick: () => store.setBpm(store.get().bpm + 2) }, "+"),
  );
  dragNumber(
    bpmValue.parentElement!,
    () => store.get().bpm,
    (v) => store.setBpm(v),
    0.5,
    BPM_MIN,
    BPM_MAX,
  );

  const swing = h("input", {
    type: "range",
    min: 0,
    max: 100,
    class: "slider",
    "aria-label": "Swing",
    oninput: (e: Event) => store.setSwing(Number((e.target as HTMLInputElement).value) / 100),
  });
  const swingValue = h("span", { class: "value small" });
  const swingBox = h(
    "label",
    { class: "knob swing", title: "Swing: koliko ritam 'njiše'" },
    h("span", { class: "label" }, "Swing"),
    swing,
    swingValue,
  );

  const random = () => store.setPattern((p) => randomizePattern(p, createRng()));
  const mutate = () => store.setPattern((p) => mutatePattern(p, createRng(), 0.5));

  const undo = h("button", { class: "ghost", title: "Poništi (Ctrl+Z)", onclick: () => store.undo() }, "↶");
  const redo = h(
    "button",
    { class: "ghost", title: "Ponovi (Ctrl+Shift+Z)", onclick: () => store.redo() },
    "↷",
  );

  const actions = h(
    "div",
    { class: "actions" },
    h(
      "button",
      { class: "action primary", onclick: random, title: "Novi ritam (R)" },
      h("span", { class: "ico" }, "⚄"),
      "Novi beat",
    ),
    h(
      "button",
      { class: "action", onclick: mutate, title: "Mala promjena (M)" },
      h("span", { class: "ico" }, "✶"),
      "Mutiraj",
    ),
    h(
      "button",
      { class: "action", onclick: () => store.setPattern(clearPattern), title: "Obriši sve" },
      "Očisti",
    ),
    undo,
    redo,
  );

  const el = h("div", { class: "transport" }, play, bpm, swingBox, actions);

  const render = () => {
    const s = store.get();
    bpmValue.textContent = String(s.bpm);
    swing.value = String(Math.round(s.swing * 100));
    swingValue.textContent = `${Math.round(s.swing * 100)}%`;
    undo.disabled = !store.canUndo();
    redo.disabled = !store.canRedo();
  };
  store.subscribe(render);
  render();

  return { el, togglePlay, random, mutate };
}

function dragNumber(
  el: HTMLElement,
  get: () => number,
  set: (v: number) => void,
  perPixel: number,
  min: number,
  max: number,
): void {
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", (e) => {
    const startY = e.clientY;
    const start = get();
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) =>
      set(Math.min(max, Math.max(min, start + (startY - ev.clientY) * perPixel)));
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  });
  el.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      set(get() + (e.deltaY < 0 ? 1 : -1));
    },
    { passive: false },
  );
}
