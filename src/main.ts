import { Engine } from "./audio/engine";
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

const store = new Store();
const engine = new Engine({
  pattern: () => store.get().pattern,
  bpm: () => store.get().bpm,
  swing: () => store.get().swing,
  volume: () => store.get().volume,
  fillEvery: () => store.get().fillEvery,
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
      h("div", { class: "brand" }, h("h1", { class: "logo" }, "Drum God"), transport.kitEl),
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

const loop = () => {
  const pos = engine.position();
  grid.frame(pos);
  circle.frame(pos);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

// Expose for debugging in the browser console.
(window as unknown as { drumGod: unknown }).drumGod = { store, engine };
