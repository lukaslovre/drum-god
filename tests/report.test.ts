import { it } from "vitest";
import { ALL_SOUNDS as KIT } from "../src/audio/sounds/index";
import { offline, render, SR, stats } from "./helpers";

// Diagnostic only: prints peak / rms / brightness per sound when REPORT=1.
it.runIf(process.env.REPORT)("sound report", async () => {
  for (const s of KIT) {
    const ctx = offline(s.length + 0.3);
    s.play(ctx, ctx.destination, 0.01, 1, 0);
    const d = await render(ctx);
    const st = stats(d);
    const early = stats(d, 0, Math.floor(SR * Math.min(0.3, s.length)));
    console.log(
      `${s.id.padEnd(8)} peak ${st.peak.toFixed(3)}  rms ${st.rms.toFixed(3)}  zcr ${Math.round(early.zcr)}`,
    );
  }
});
