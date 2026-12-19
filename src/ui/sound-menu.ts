import type { Engine } from "../audio/engine";
import { slotVariants } from "../audio/kits";
import { SOUNDS } from "../audio/sounds/index";
import type { Store } from "../state";
import { h } from "./dom";

export type SoundMenu = ReturnType<typeof createSoundMenu>;

/**
 * Row name sticker that opens that row's sound variants. Picking one plays it
 * and keeps the list open, so you can click through and compare.
 * One shared pop-up lives on <body>: views rebuild their rows when a sound
 * changes, and the open list must survive that.
 */
export function createSoundMenu(store: Store, engine: Engine) {
  const list = h("div", { class: "dd-list sound-menu", role: "listbox" });
  list.hidden = true;
  document.body.append(list);
  let row = -1;
  let anchor: HTMLElement | null = null;

  const play = (ti: number) => {
    const t = store.get().pattern.tracks[ti];
    if (t && !engine.playing) engine.preview(t.sound, t.id, t.volume, 0.9, 0);
  };

  const render = () => {
    if (list.hidden) return;
    const { pattern } = store.get();
    const cur = pattern.tracks[row]?.sound;
    for (const item of list.children) {
      const el = item as HTMLElement;
      el.setAttribute("aria-selected", String(el.dataset.id === cur));
    }
  };

  const close = () => {
    if (list.hidden) return;
    list.hidden = true;
    for (const s of document.querySelectorAll('.sticker[aria-expanded="true"]'))
      s.setAttribute("aria-expanded", "false");
    anchor = null;
    row = -1;
  };

  const open = (ti: number, el: HTMLElement) => {
    const { pattern } = store.get();
    row = ti;
    anchor = el;
    const name = SOUNDS[pattern.tracks[ti]!.sound]!.name;
    list.setAttribute("aria-label", `Zvuk za ${name}`);
    list.replaceChildren(
      ...slotVariants(pattern.kit, ti).map((v) =>
        h(
          "button",
          {
            class: "dd-item",
            role: "option",
            "data-id": v.sound.id,
            onclick: () => {
              if (store.get().pattern.tracks[ti]?.sound !== v.sound.id) store.setSound(ti, v.sound.id);
              play(ti);
            },
          },
          v.label,
        ),
      ),
    );
    const r = el.getBoundingClientRect();
    list.style.left = `${r.left + window.scrollX}px`;
    list.style.top = `${r.bottom + window.scrollY + 8}px`;
    list.hidden = false;
    el.setAttribute("aria-expanded", "true");
    render();
    play(ti);
    (
      list.querySelector<HTMLElement>('[aria-selected="true"]') ?? list.querySelector<HTMLElement>("button")
    )?.focus();
  };

  document.addEventListener("pointerdown", (e) => {
    const t = e.target as Node;
    if (!list.contains(t) && !anchor?.contains(t)) close();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !list.hidden) {
      const a = anchor;
      close();
      a?.focus();
      e.stopPropagation();
    }
  });
  window.addEventListener("resize", close);
  store.subscribe(() => {
    // A new kit means a different set of rows: the open list is stale.
    if (!list.hidden && list.dataset.kit !== store.get().pattern.kit) close();
    render();
  });

  /** The sticker for row `ti`: shows the instrument, click opens its sounds. */
  const sticker = (ti: number): HTMLElement => {
    const t = store.get().pattern.tracks[ti]!;
    const name = SOUNDS[t.sound]!.name;
    const variants = slotVariants(store.get().pattern.kit, ti);
    const picked = variants.find((v) => v.sound.id === t.sound)?.label;
    const state = variants.length > 1 && picked ? ` (${picked})` : "";
    const el = h(
      "button",
      {
        class: "sticker",
        title: "Promijeni zvuk",
        "aria-label": `${name}${state}: promijeni zvuk`,
        "aria-haspopup": "listbox",
        "aria-expanded": String(row === ti && !list.hidden),
        onclick: () => {
          if (row === ti && !list.hidden) close();
          else {
            list.dataset.kit = store.get().pattern.kit;
            open(ti, el);
          }
        },
      },
      h("span", { class: "sticker-name" }, name),
      h("span", { class: "sticker-caret", "aria-hidden": "true" }),
    );
    // Row was rebuilt while its list is open: point the list at the new sticker.
    if (row === ti && !list.hidden) anchor = el;
    return el;
  };

  return { sticker };
}
