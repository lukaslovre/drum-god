import type { Engine } from "../audio/engine";
import { KITS } from "../audio/kits";
import { clearPattern, mutatePattern, randomizePattern } from "../model/pattern";
import { createRng } from "../model/rng";
import { BPM_MAX, BPM_MIN } from "../model/timing";
import { defaultState, type Store } from "../state";
import { h } from "./dom";
import { createDropdown } from "./dropdown";
import { createKnob } from "./knob";

export interface Transport {
  el: HTMLElement;
  /** Kit picker, placed under the logo. */
  kitEl: HTMLElement;
  togglePlay(): void;
  random(): void;
  mutate(): void;
}

export function createTransport(store: Store, engine: Engine): Transport {
  const play = h("button", { class: "play", title: "Play (Space)", "aria-label": "Play" });
  const togglePlay = () => {
    if (engine.playing) engine.stop();
    else engine.start();
    play.classList.toggle("playing", engine.playing);
    play.setAttribute("aria-label", engine.playing ? "Stop" : "Play");
    play.title = engine.playing ? "Stop (Space)" : "Play (Space)";
  };
  play.addEventListener("click", togglePlay);

  const defaults = defaultState();
  const tempo = createKnob({
    label: "Tempo",
    min: BPM_MIN,
    max: BPM_MAX,
    reset: defaults.bpm,
    perPixel: 0.6,
    step: 1,
    format: (v) => String(v),
    get: () => store.get().bpm,
    set: (v) => store.setBpm(v),
  });
  const swing = createKnob({
    label: "Swing",
    min: 0,
    max: 1,
    reset: defaults.swing,
    perPixel: 0.006,
    step: 0.05,
    format: (v) => `${Math.round(v * 100)}%`,
    get: () => store.get().swing,
    set: (v) => store.setSwing(v),
  });

  const volume = createKnob({
    label: "Glasnoća",
    min: 0,
    max: 1,
    reset: defaults.volume,
    perPixel: 0.006,
    step: 0.05,
    format: (v) => `${Math.round(v * 100)}%`,
    get: () => store.get().volume,
    set: (v) => store.setVolume(v),
  });

  const kit = createDropdown({
    label: "Kit",
    options: KITS.map((k) => ({ id: k.id, name: k.name })),
    get: () => store.get().pattern.kit,
    set: (id) => store.setKit(id),
  });

  const random = () => store.setPattern((p) => randomizePattern(p, createRng()));
  const mutate = () => store.setPattern((p) => mutatePattern(p, createRng(), 0.5));

  const key = (label: string, title: string, onclick: () => void, extra = "") =>
    h("button", { class: `key ${extra}`, title, onclick }, label);

  const undo = key("↶", "Poništi (Ctrl+Z)", () => store.undo(), "small");
  const redo = key("↷", "Ponovi (Ctrl+Shift+Z)", () => store.redo(), "small");
  undo.setAttribute("aria-label", "Poništi");
  redo.setAttribute("aria-label", "Ponovi");

  const el = h(
    "div",
    { class: "transport" },
    play,
    h("div", { class: "knobs" }, tempo.el, swing.el, volume.el),
    h(
      "div",
      { class: "keys" },
      key("Novi beat", "Novi beat (R)", random, "big"),
      key("Mutiraj", "Malo promijeni beat (M)", mutate),
      key("Očisti", "Obriši sve udarce", () => store.setPattern(clearPattern)),
      h("div", { class: "history" }, undo, redo),
    ),
  );

  const render = () => {
    tempo.render();
    swing.render();
    volume.render();
    kit.render();
    undo.disabled = !store.canUndo();
    redo.disabled = !store.canRedo();
  };
  store.subscribe(render);
  render();

  return { el, kitEl: kit.el, togglePlay, random, mutate };
}
