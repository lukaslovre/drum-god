import { h } from "./dom";

const VIEW_KEY = "drum-god:view";

export interface View {
  id: string;
  name: string;
  el: HTMLElement;
}

/** Tabs that switch between views of the same beat. The choice is remembered. */
export function createViews(views: View[]): { el: HTMLElement } {
  const saved = localStorage.getItem(VIEW_KEY);
  let current = views.find((v) => v.id === saved)?.id ?? views[0]!.id;
  const tabs = views.map((v) =>
    h(
      "button",
      {
        class: "view-tab",
        role: "tab",
        onclick: () => {
          current = v.id;
          localStorage.setItem(VIEW_KEY, current);
          render();
        },
      },
      v.name,
    ),
  );
  const render = () => {
    views.forEach((v, i) => {
      v.el.hidden = v.id !== current;
      tabs[i]!.setAttribute("aria-selected", String(v.id === current));
    });
  };
  render();
  return {
    el: h(
      "div",
      { class: "views" },
      h("div", { class: "view-tabs", role: "tablist", "aria-label": "Prikaz" }, ...tabs),
      ...views.map((v) => v.el),
    ),
  };
}
