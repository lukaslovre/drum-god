import type { Engine } from "../audio/engine";
import { slotVariants, type Variant } from "../audio/kits";
import { SOUNDS } from "../audio/sounds/index";
import type { Store } from "../state";
import { h } from "./dom";

export type SoundMenu = ReturnType<typeof createSoundMenu>;

/** What a menu picks a sound for: a drum row, or the melody. */
export interface MenuSource {
  /** Identifies the source across rebuilds, e.g. "row:2" or "lead". */
  key: string;
  name: string;
  variants(): Variant[];
  current(): string;
  pick(id: string): void;
  /** Play the current sound, so you hear what you picked. */
  play(): void;
}

/**
 * Sticker that opens a list of sounds. Picking one plays it and keeps the list
 * open, so you can click through and compare.
 * One shared pop-up lives on <body>: views rebuild their rows when a sound
 * changes, and the open list must survive that.
 */
export function createSoundMenu(store: Store, engine: Engine) {
  const list = h("div", { class: "dd-list sound-menu", role: "listbox" });
  list.hidden = true;
  document.body.append(list);
  let source: MenuSource | null = null;
  let anchor: HTMLElement | null = null;

  const isOpen = (key: string) => !list.hidden && source?.key === key;

  const render = () => {
    if (list.hidden || !source) return;
    const cur = source.current();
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
    source = null;
  };

  const open = (src: MenuSource, el: HTMLElement) => {
    source = src;
    anchor = el;
    list.dataset.kit = store.get().pattern.kit;
    list.setAttribute("aria-label", `Zvuk za ${src.name}`);
    list.replaceChildren(
      ...src.variants().map((v) =>
        h(
          "button",
          {
            class: "dd-item",
            role: "option",
            "data-id": v.sound.id,
            onclick: () => {
              if (src.current() !== v.sound.id) src.pick(v.sound.id);
              src.play();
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
    src.play();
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
    // A new kit means a different set of sounds: the open list is stale.
    if (!list.hidden && list.dataset.kit !== store.get().pattern.kit) close();
    render();
  });

  /** A sticker showing `name`; click opens the sounds of `src`. */
  const button = (src: MenuSource, label: string): HTMLElement => {
    const el = h(
      "button",
      {
        class: "sticker",
        title: "Promijeni zvuk",
        "aria-label": label,
        "aria-haspopup": "listbox",
        "aria-expanded": String(isOpen(src.key)),
        onclick: () => (isOpen(src.key) ? close() : open(src, el)),
      },
      h("span", { class: "sticker-name" }, src.name),
      h("span", { class: "sticker-caret", "aria-hidden": "true" }),
    );
    // Rebuilt while its list is open: point the list at the new sticker.
    if (isOpen(src.key)) anchor = el;
    return el;
  };

  /** Label with the picked variant, so the accessibility tree shows the sound. */
  const labelFor = (src: MenuSource) => {
    const variants = src.variants();
    const picked = variants.find((v) => v.sound.id === src.current())?.label;
    const state = variants.length > 1 && picked ? ` (${picked})` : "";
    return `${src.name}${state}: promijeni zvuk`;
  };

  /** The sticker for drum row `ti`. */
  const sticker = (ti: number): HTMLElement => {
    const track = () => store.get().pattern.tracks[ti]!;
    const src: MenuSource = {
      key: `row:${ti}`,
      name: SOUNDS[track().sound]!.name,
      variants: () => slotVariants(store.get().pattern.kit, ti),
      current: () => track().sound,
      pick: (id) => store.setSound(ti, id),
      play: () => {
        const t = track();
        if (!engine.playing) engine.preview(t.sound, t.id, t.volume, 0.9, 0);
      },
    };
    return button(src, labelFor(src));
  };

  return { sticker, button, labelFor };
}
