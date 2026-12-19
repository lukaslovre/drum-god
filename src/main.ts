import { Engine } from "./audio/engine";
import { Store } from "./state";
import { h } from "./ui/dom";
import { createGrid } from "./ui/grid";
import { createTransport } from "./ui/transport";
import "./style.css";

const store = new Store();
const engine = new Engine({
  pattern: () => store.get().pattern,
  bpm: () => store.get().bpm,
  swing: () => store.get().swing,
});

const transport = createTransport(store, engine);
const grid = createGrid(store, engine);

const app = document.getElementById("app")!;
app.append(
  h("header", { class: "top" }, h("h1", { class: "logo" }, "DRUM", h("span", {}, "GOD")), transport.el),
  h("main", {}, grid.el),
  h(
    "footer",
    { class: "hints" },
    hint("Space", "play/stop"),
    hint("R", "novi beat"),
    hint("M", "mutiraj"),
    hint("Ctrl+Z", "poništi"),
    hint("Desni klik / Shift", "jačina udarca"),
    hint("Povuci", "crtaj po redu"),
  ),
);

function hint(key: string, text: string) {
  return h("span", { class: "hint" }, h("kbd", {}, key), text);
}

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
  } else if (!mod && e.key.toLowerCase() === "m") {
    transport.mutate();
  }
});

// Stop a focused button from also "clicking" on Space.
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") e.preventDefault();
});

const loop = () => {
  grid.frame(engine.currentStep());
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

// Expose for debugging in the browser console.
(window as unknown as { drumGod: unknown }).drumGod = { store, engine };
