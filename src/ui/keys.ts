import type { Engine } from "../audio/engine";
import { leadVariants } from "../audio/kits";
import { SOUNDS } from "../audio/sounds/index";
import { noteName } from "../audio/sounds/trap";
import { SCALE } from "../model/pattern";
import type { Store } from "../state";
import { h } from "./dom";
import type { MenuSource, SoundMenu } from "./sound-menu";

/**
 * Live melody: the two letter rows of the computer keyboard play the scale
 * the 808/bass is in, so no note is wrong. Bottom row (Z…) low, home row (A…)
 * the same notes an octave up. Keys are physical positions (KeyboardEvent.code),
 * labelled with what this keyboard layout prints on them (Y on a Croatian Z).
 */
const ROWS: { codes: string[]; octave: number }[] = [
  { codes: ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL"], octave: 12 },
  { codes: ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period"], octave: 0 },
];

const fallbackLabel = (code: string) =>
  code === "Comma" ? "," : code === "Period" ? "." : code.replace("Key", "");

type LayoutMap = { get(code: string): string | undefined };
type WithKeyboard = Navigator & { keyboard?: { getLayoutMap(): Promise<LayoutMap> } };

export function createKeys(store: Store, engine: Engine, menu: SoundMenu): { el: HTMLElement } {
  const byCode = new Map<string, { el: HTMLElement; pitch: number }>();
  const letters: { code: string; el: HTMLElement }[] = [];

  const play = (pitch: number) => {
    const s = store.get();
    engine.playNote(s.lead, pitch, s.snap);
  };

  const press = (code: string) => {
    const k = byCode.get(code);
    if (!k) return;
    play(k.pitch);
    k.el.classList.remove("down");
    // Restart the light even on a fast repeat of the same key.
    void k.el.offsetWidth;
    k.el.classList.add("down");
  };
  const release = (code: string) => byCode.get(code)?.el.classList.remove("down");

  const rows = ROWS.map(({ codes, octave }, ri) =>
    h(
      "div",
      { class: `lkey-row${ri === 1 ? " low" : ""}` },
      ...codes.map((code, i) => {
        const pitch = SCALE[i]! + octave;
        const letter = h("span", { class: "lkey-letter" }, fallbackLabel(code));
        const el = h(
          "button",
          {
            class: "lkey",
            tabindex: "-1",
            "aria-label": `Nota ${noteName(pitch)}, tipka ${fallbackLabel(code)}`,
            onpointerdown: (e: PointerEvent) => {
              e.preventDefault();
              press(code);
            },
            onpointerup: () => release(code),
            onpointerleave: () => release(code),
          },
          letter,
          h("span", { class: "lkey-note" }, noteName(pitch)),
        );
        byCode.set(code, { el, pitch });
        letters.push({ code, el: letter });
        return el;
      }),
    ),
  );

  // Show the letters this keyboard actually has (e.g. Y instead of Z on QWERTZ).
  void (navigator as WithKeyboard).keyboard
    ?.getLayoutMap()
    .then((map) => {
      for (const { code, el } of letters) {
        const label = map.get(code)?.toUpperCase();
        if (!label) continue;
        el.textContent = label;
        const key = byCode.get(code)!;
        key.el.setAttribute("aria-label", `Nota ${noteName(key.pitch)}, tipka ${label}`);
      }
    })
    .catch(() => {});

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
    if (!byCode.has(e.code)) return;
    e.preventDefault();
    press(e.code);
  });
  window.addEventListener("keyup", (e) => release(e.code));
  window.addEventListener("blur", () => {
    for (const k of byCode.values()) k.el.classList.remove("down");
  });

  const variants = () => leadVariants(store.get().pattern.kit);
  // The sticker shows the sound itself ("Zvona"); the heading next to it says what it is.
  const soundLabel = () => {
    const label = variants().find((v) => v.sound.id === store.get().lead)?.label ?? "zvuk";
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  const source = (): MenuSource => ({
    key: "lead",
    name: soundLabel(),
    variants,
    current: () => store.get().lead,
    pick: (id) => store.setLead(id),
    play: () => play(0),
  });

  const snap = h("button", {
    class: "snap-button",
    title: "Note koje sviraš sjedaju točno na ritam",
    onclick: () => store.setSnap(!store.get().snap),
  });
  const head = h("div", { class: "melody-head" });
  const el = h(
    "section",
    { class: "melody", "aria-label": "Melodija" },
    head,
    h("div", { class: "lkey-rows" }, ...rows),
  );

  let shown = "";
  const render = () => {
    const s = store.get();
    el.style.setProperty("--hue", String(SOUNDS[s.lead]?.hue ?? 50));
    snap.setAttribute("aria-pressed", String(s.snap));
    snap.replaceChildren(h("span", { class: "snap-led", "aria-hidden": "true" }), "Na ritam");
    // The sticker's label names the sound: rebuild it when the sound or kit changes.
    const key = `${s.pattern.kit}|${s.lead}`;
    if (key !== shown) {
      shown = key;
      const src = source();
      head.replaceChildren(
        h("h2", { class: "melody-title" }, "Melodija"),
        menu.button(src, `Melodija: ${src.name}, promijeni zvuk`),
        snap,
      );
    }
  };
  store.subscribe(render);
  render();

  return { el };
}
