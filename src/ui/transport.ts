import type { Engine } from "../audio/engine";
import { KITS, kitById } from "../audio/kits";
import { newBeat } from "../model/generate";
import { clearPattern, type Pattern } from "../model/pattern";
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
  mixEl: HTMLElement;
  togglePlay(): void;
  random(): void;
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
    reset: () => kitById(store.get().pattern.kit).bpm,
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
    reset: () => kitById(store.get().pattern.kit).swing,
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
    reset: () => defaults.volume,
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

  // Recent beats, so "Novi beat" keeps going somewhere new instead of circling back.
  const recent: Pattern[] = [];
  const random = () =>
    store.setPattern((p) => {
      recent.push(p);
      if (recent.length > 6) recent.shift();
      return newBeat(p, createRng(), recent);
    });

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

  // The mix on/off, so the dry sounds can be compared with the mixed ones.
  const mix = h("button", {
    class: "toggle",
    title: "Prostor, stereo i 808 koji se odmakne kicku",
    onclick: () => store.setMix(!store.get().mix),
  });
  const renderMix = () => {
    mix.setAttribute("aria-pressed", String(store.get().mix));
    mix.replaceChildren(h("span", { class: "toggle-led", "aria-hidden": "true" }), "Miks");
  };
  store.subscribe(renderMix);
  renderMix();

  return { el, kitEl: kit.el, mixEl: mix, togglePlay, random };
}
