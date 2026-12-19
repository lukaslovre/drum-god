import { h } from "./dom";

export interface KnobOptions {
  label: string;
  min: number;
  max: number;
  /** Value on double-click. */
  /** Value a double-click returns to. */
  reset: () => number;
  /** Units per pixel of vertical drag. */
  perPixel: number;
  step: number;
  format: (v: number) => string;
  get: () => number;
  set: (v: number) => void;
}

/** Rotary knob: drag up/down, scroll, arrow keys, double-click to reset. */
export function createKnob(o: KnobOptions): { el: HTMLElement; render(): void } {
  const cap = h("div", { class: "knob-cap" }, h("span", { class: "knob-mark" }));
  // Scale ticks printed around the knob, from -135deg to +135deg.
  const dial = h("div", { class: "knob-dial" });
  for (let i = 0; i <= 10; i++) {
    dial.append(h("span", { class: "knob-tick", style: `--a:${-135 + i * 27}deg` }));
  }
  dial.append(cap);
  const value = h("span", { class: "knob-value" });
  const el = h(
    "div",
    {
      class: "knob",
      role: "slider",
      tabindex: 0,
      "aria-label": o.label,
      "aria-valuemin": o.min,
      "aria-valuemax": o.max,
    },
    dial,
    h("span", { class: "knob-label" }, o.label),
    value,
  );
  const clampSet = (v: number) => o.set(Math.min(o.max, Math.max(o.min, v)));

  cap.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const start = o.get();
    cap.setPointerCapture(e.pointerId);
    el.classList.add("turning");
    const move = (ev: PointerEvent) => clampSet(start + (startY - ev.clientY) * o.perPixel);
    const up = () => {
      el.classList.remove("turning");
      cap.removeEventListener("pointermove", move);
      cap.removeEventListener("pointerup", up);
    };
    cap.addEventListener("pointermove", move);
    cap.addEventListener("pointerup", up);
  });
  el.addEventListener("dblclick", () => clampSet(o.reset()));
  el.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      clampSet(o.get() + (e.deltaY < 0 ? o.step : -o.step));
    },
    { passive: false },
  );
  el.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") clampSet(o.get() + o.step);
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft") clampSet(o.get() - o.step);
    else return;
    e.preventDefault();
  });

  return {
    el,
    render() {
      const v = o.get();
      const t = (v - o.min) / (o.max - o.min);
      cap.style.setProperty("--turn", `${-135 + t * 270}deg`);
      value.textContent = o.format(v);
      el.setAttribute("aria-valuenow", String(v));
      el.setAttribute("aria-valuetext", o.format(v));
    },
  };
}
