import { h } from "./dom";

export interface DropdownOptions {
  label: string;
  options: { id: string; name: string }[];
  get: () => string;
  set: (id: string) => void;
}

/** Plastic dropdown button with a pop-up list. Closes on choice, outside click or Escape. */
export function createDropdown(o: DropdownOptions): { el: HTMLElement; render(): void } {
  const value = h("span", { class: "dd-value" });
  const button = h(
    "button",
    { class: "dd-button", "aria-haspopup": "listbox", "aria-expanded": "false" },
    h("span", { class: "dd-label" }, o.label),
    value,
    h("span", { class: "dd-caret", "aria-hidden": "true" }),
  );
  const list = h("div", { class: "dd-list", role: "listbox", "aria-label": o.label });
  list.hidden = true;
  const items = o.options.map((opt) => {
    const item = h(
      "button",
      {
        class: "dd-item",
        role: "option",
        onclick: () => {
          close();
          if (opt.id !== o.get()) o.set(opt.id);
        },
      },
      opt.name,
    );
    item.dataset.id = opt.id;
    list.append(item);
    return item;
  });
  const el = h("div", { class: "dropdown" }, button, list);

  const open = () => {
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    (items.find((i) => i.dataset.id === o.get()) ?? items[0])?.focus();
  };
  const close = () => {
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
  };
  button.addEventListener("click", () => (list.hidden ? open() : close()));
  document.addEventListener("pointerdown", (e) => {
    if (!el.contains(e.target as Node)) close();
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !list.hidden) {
      close();
      button.focus();
      e.stopPropagation();
    }
  });

  return {
    el,
    render() {
      const cur = o.get();
      value.textContent = o.options.find((x) => x.id === cur)?.name ?? cur;
      button.setAttribute("aria-label", `${o.label}: ${value.textContent}`);
      for (const i of items) i.setAttribute("aria-selected", String(i.dataset.id === cur));
    },
  };
}
