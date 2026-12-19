import { Engine } from "./audio/engine";
import { loadSamples } from "./audio/samples";
import { Store } from "./state";
import { createCircle } from "./ui/circle";
import { h } from "./ui/dom";
import { createGrid } from "./ui/grid";
import { createKeys } from "./ui/keys";
import { createSoundMenu } from "./ui/sound-menu";
import { createTransport } from "./ui/transport";
import { createViews } from "./ui/views";
import "@fontsource-variable/fredoka";
import "./style.css";
import "./ui/views.css";
import "./ui/sound-menu.css";
import "./ui/keys.css";
import "./ui/circle.css";

// Recorded samples first (if this machine has them): saved beats may use them.
await loadSamples();

const store = new Store();
const engine = new Engine({
  pattern: () => store.get().pattern,
  bpm: () => store.get().bpm,
  swing: () => store.get().swing,
  volume: () => store.get().volume,
  fillEvery: () => store.get().fillEvery,
  mix: () => store.get().mix,
});

const transport = createTransport(store, engine);
const menu = createSoundMenu(store, engine);
const grid = createGrid(store, engine, menu);
const circle = createCircle(store, engine, menu);
const keys = createKeys(store, engine, menu);
const views = createViews([
  { id: "grid", name: "Grid", el: grid.el },
  { id: "circle", name: "Krug", el: circle.el },
]);

const app = document.getElementById("app")!;
app.append(
  h(
    "div",
    { class: "device" },
    h(
      "header",
      { class: "top" },
      h(
        "div",
        { class: "brand" },
        h("h1", { class: "logo" }, "Drum God"),
        h("div", { class: "brand-row" }, transport.kitEl, transport.mixEl),
      ),
      transport.el,
    ),
    views.el,
    keys.el,
  ),
);

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) transport.togglePlay();
  } else if (mod && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) store.redo();
    else store.undo();
  } else if (mod && e.key.toLowerCase() === "y") {
    e.preventDefault();
    store.redo();
  } else if (!mod && e.key.toLowerCase() === "r") {
    transport.random();
  }
});

// Stop a focused button from also "clicking" on Space.
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") e.preventDefault();
});

/**
 * Scale the whole device to the window: smaller laptops shrink it, big screens
 * grow it (up to MAX_ZOOM). The layout itself never changes.
 */
const MAX_ZOOM = 1.35;
const MARGIN = 32;
const device = app.firstElementChild as HTMLElement;
const fitToWindow = () => {
  device.style.zoom = "1";
  // Size for the tallest view, so switching Grid/Krug doesn't resize the device.
  const views = [grid.el, circle.el];
  const wasHidden = views.map((v) => v.hidden);
  let width = 0;
  let height = 0;
  for (const view of views) {
    for (const v of views) v.hidden = v !== view;
    const r = device.getBoundingClientRect();
    width = Math.max(width, r.width);
    height = Math.max(height, r.height);
  }
  views.forEach((v, i) => {
    v.hidden = wasHidden[i]!;
  });
  const zoom = Math.min((innerWidth - MARGIN * 2) / width, (innerHeight - MARGIN * 2) / height, MAX_ZOOM);
  device.style.zoom = String(Math.max(zoom, 0.5));
};
fitToWindow();
window.addEventListener("resize", fitToWindow);
// The font changes text sizes once it loads.
void document.fonts.ready.then(fitToWindow);

const loop = () => {
  const pos = engine.position();
  grid.frame(pos);
  circle.frame(pos);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

// Expose for debugging in the browser console.
(window as unknown as { drumGod: unknown }).drumGod = { store, engine };
