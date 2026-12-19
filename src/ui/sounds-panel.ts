import type { Engine } from "../audio/engine";
import { kitById, slotVariants } from "../audio/kits";
import type { Store } from "../state";
import { h } from "./dom";

/**
 * "Zvukovi" panel: for each row of the current kit, pick one of its sound
 * variants. Opens in place of the grid; the beat keeps playing so you hear
 * the change in context.
 */
export function createSoundsPanel(
  store: Store,
  engine: Engine,
  grid: HTMLElement,
): { button: HTMLElement; el: HTMLElement } {
  const button = h(
    "button",
    { class: "dd-button", title: "Odaberi zvukove ovog kita", "aria-expanded": "false" },
    "Zvukovi",
  );
  const title = h("h2", { class: "panel-title" });
  const list = h("div", { class: "sound-list" });
  const done = h("button", { class: "key big", onclick: () => toggle(false) }, "Gotovo");
  const el = h(
    "section",
    { class: "grid sounds-panel", "aria-label": "Zvukovi" },
    h("div", { class: "panel-head" }, title, done),
    list,
  );
  el.hidden = true;
  let builtFor = "";

  const toggle = (open: boolean) => {
    // Same height as the grid it replaces, so the device doesn't jump.
    if (open) el.style.minHeight = `${grid.offsetHeight}px`;
    el.hidden = !open;
    grid.hidden = open;
    button.setAttribute("aria-expanded", String(open));
    button.classList.toggle("active", open);
    if (open) render();
  };
  button.addEventListener("click", () => toggle(Boolean(el.hidden)));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.hidden) toggle(false);
  });

  const build = (kitId: string) => {
    const kit = kitById(kitId);
    builtFor = kitId;
    title.textContent = `Zvukovi: ${kit.name}`;
    list.replaceChildren(
      ...kit.slots.map((slot, ti) => {
        const first = slot[0]!.sound;
        const buttons = slotVariants(kitId, ti).map((v) =>
          h(
            "button",
            {
              class: "key variant",
              "data-sound": v.sound.id,
              onclick: () => {
                store.setSound(ti, v.sound.id);
                const t = store.get().pattern.tracks[ti]!;
                if (!engine.playing) engine.preview(v.sound.id, t.id, t.volume, 0.9, 0);
              },
            },
            v.label,
          ),
        );
        return h(
          "div",
          { class: "sound-row", style: `--hue:${first.hue}` },
          h("span", { class: "sticker" }, first.name),
          h("div", { class: "variants" }, ...buttons),
          h("span", { class: "unused-tag" }, "nema udaraca"),
        );
      }),
    );
  };

  const render = () => {
    const { pattern } = store.get();
    if (el.hidden) return;
    if (builtFor !== pattern.kit) build(pattern.kit);
    // Rows with no hits in the beat are dimmed: you won't hear a change there.
    [...list.children].forEach((row, ti) => {
      const used = pattern.tracks[ti]?.steps.some((v) => v > 0) ?? false;
      row.classList.toggle("unused", !used);
    });
    list.querySelectorAll<HTMLButtonElement>(".variant").forEach((b) => {
      const row = b.closest(".sound-row");
      const ti = row ? [...list.children].indexOf(row) : -1;
      const picked = pattern.tracks[ti]?.sound === b.dataset.sound;
      b.classList.toggle("picked", picked);
      b.setAttribute("aria-pressed", String(picked));
    });
  };
  store.subscribe(render);
  render();

  return { button, el };
}
