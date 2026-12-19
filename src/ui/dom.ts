/** `never` param: accepts any listener signature, e.g. (e: PointerEvent) => void. */
type Handler = (e: never) => void;
type Attrs = Record<string, string | number | boolean | undefined | Handler>;

/** Minimal element helper: h("button", { class: "x", onclick }, "text") */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") {
      el.addEventListener(k.slice(2), v as EventListener);
    } else {
      el.setAttribute(k, v === true ? "" : String(v));
    }
  }
  el.append(...children);
  return el;
}
