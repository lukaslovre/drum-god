/**
 * Temporary sound lab: pick the best variant of each trap sound by ear.
 * The user copies the result and sends it back; the chosen variants then
 * become the trap kit's sounds (src/audio/kits.ts).
 */
import { Engine } from "./audio/engine";
import { TRAP_VARIANTS } from "./audio/sounds/trap";
import { createKitPattern } from "./model/presets";
import { Store } from "./state";
import { h } from "./ui/dom";
import "@fontsource-variable/fredoka";
import "./style.css";
import "./lab.css";

const PICKS_KEY = "drum-god:lab-picks";
const slots = Object.keys(TRAP_VARIANTS);
const letter = (i: number) => String.fromCharCode(65 + i);

const saved = JSON.parse(localStorage.getItem(PICKS_KEY) ?? "{}") as Record<string, number>;
const picks: Record<string, number> = Object.fromEntries(slots.map((s) => [s, saved[s] ?? 0]));

const kit = createKitPattern("trap");
const store = new Store({ pattern: kit, bpm: 140, swing: 0, volume: 0.9 });
const engine = new Engine({
  pattern: () => store.get().pattern,
  bpm: () => store.get().bpm,
  swing: () => store.get().swing,
  volume: () => store.get().volume,
});

/** Tracks keep their id (and groove); only the sound is swapped for the picked variant. */
const applyPicks = () =>
  store.setPattern((p) => ({
    ...p,
    tracks: p.tracks.map((t, i) => {
      const slot = slots[i];
      const variant = slot ? TRAP_VARIANTS[slot]![picks[slot]!] : undefined;
      return variant ? { ...t, sound: variant.sound.id } : t;
    }),
  }));
applyPicks();

const summary = h("p", { class: "lab-summary" });
const summaryText = () =>
  slots
    .map((s) => {
      const i = picks[s]!;
      return `${TRAP_VARIANTS[s]![i]!.sound.name}: ${letter(i)} (${TRAP_VARIANTS[s]![i]!.label})`;
    })
    .join(", ");

const rows = slots.map((slot) => {
  const variants = TRAP_VARIANTS[slot]!;
  const first = variants[0]!.sound;
  const buttons = variants.map((v, i) =>
    h(
      "button",
      {
        class: "key lab-variant",
        onclick: () => {
          picks[slot] = i;
          localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
          applyPicks();
          render();
          if (!engine.playing) engine.preview(v.sound.id, first.id, 0.9, 0.9, 0);
        },
      },
      h("b", {}, letter(i)),
      ` ${v.label}`,
    ),
  );
  return {
    buttons,
    el: h(
      "div",
      { class: "lab-row", style: `--hue:${first.hue}` },
      h("span", { class: "sticker" }, first.name),
      h("div", { class: "lab-variants" }, ...buttons),
    ),
  };
});

const play = h("button", {
  class: "play",
  "aria-label": "Play",
  title: "Pusti trap beat s odabranim zvukovima (Space)",
});
const togglePlay = () => {
  if (engine.playing) engine.stop();
  else engine.start();
  play.classList.toggle("playing", engine.playing);
  play.setAttribute("aria-label", engine.playing ? "Stop" : "Play");
};
play.addEventListener("click", togglePlay);
window.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  e.preventDefault();
  if (!e.repeat) togglePlay();
});

const copy = h(
  "button",
  {
    class: "key big",
    onclick: async () => {
      await navigator.clipboard.writeText(summaryText());
      copy.textContent = "Kopirano";
      setTimeout(() => (copy.textContent = "Kopiraj izbor"), 1500);
    },
  },
  "Kopiraj izbor",
);

function render() {
  rows.forEach((r, ri) => {
    r.buttons.forEach((b, i) => {
      b.classList.toggle("picked", picks[slots[ri]!] === i);
      b.setAttribute("aria-pressed", String(picks[slots[ri]!] === i));
    });
  });
  summary.textContent = summaryText();
}
render();

document
  .getElementById("app")!
  .append(
    h(
      "div",
      { class: "device lab" },
      h(
        "header",
        { class: "top" },
        h("h1", { class: "logo" }, "Zvučni lab"),
        play,
        h(
          "p",
          { class: "lab-intro" },
          "Klikni varijantu da je čuješ, pusti beat da je čuješ u ritmu. Kad odabereš sve, kopiraj izbor i pošalji ga.",
        ),
      ),
      h("div", { class: "grid lab-list" }, ...rows.map((r) => r.el)),
      h("footer", { class: "lab-footer" }, summary, copy),
    ),
  );
