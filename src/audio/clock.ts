import { STEP_COUNT } from "../model/pattern";
import { stepDuration, swingOffset } from "../model/timing";

/** A live note this far into a step (share of the step) still counts as on it. */
const SNAP_LATE = 0.4;

export interface ScheduledStep {
  step: number;
  /** Bars since play started, 0-based. */
  bar: number;
  /** Audio-clock time the step should sound at (swing already applied). */
  time: number;
}

/**
 * Lookahead step clock (pure logic, no audio): call pump(now) often and it
 * returns every step that falls inside the next `lookahead` seconds.
 * Tempo and swing are read on every step, so changes apply immediately.
 */
export class StepClock {
  private nextGridTime = 0;
  private nextStep = 0;
  private bar = 0;

  constructor(
    private readonly getBpm: () => number,
    private readonly getSwing: () => number,
    private readonly lookahead = 0.12,
  ) {}

  start(now: number): void {
    this.nextGridTime = now + 0.05;
    this.nextStep = 0;
    this.bar = 0;
  }

  /**
   * When a live note should sound so it sits on the beat. `heard` is the
   * moment the player hears (audio time minus output latency), `now` the
   * earliest time we can still schedule. Just after a step the note plays at
   * once (a little late is fine); otherwise it waits for the next step.
   */
  snap(heard: number, now: number): number {
    const bpm = this.getBpm();
    const swing = this.getSwing();
    const d = stepDuration(bpm);
    let prev = Number.NEGATIVE_INFINITY;
    let next = Number.POSITIVE_INFINITY;
    for (let k = -8; k <= 2; k++) {
      const step = (((this.nextStep + k) % STEP_COUNT) + STEP_COUNT) % STEP_COUNT;
      const t = this.nextGridTime + k * d + swingOffset(step, bpm, swing);
      if (t <= heard) prev = Math.max(prev, t);
      else next = Math.min(next, t);
    }
    if (!Number.isFinite(prev) || !Number.isFinite(next)) return now;
    if (heard - prev < SNAP_LATE * (next - prev)) return now;
    return Math.max(now, next);
  }

  pump(now: number): ScheduledStep[] {
    const out: ScheduledStep[] = [];
    // If the tab was asleep and we fell far behind, jump ahead instead of machine-gunning.
    if (this.nextGridTime < now - 0.2) this.nextGridTime = now + 0.01;
    while (this.nextGridTime < now + this.lookahead) {
      const bpm = this.getBpm();
      out.push({
        step: this.nextStep,
        bar: this.bar,
        time: this.nextGridTime + swingOffset(this.nextStep, bpm, this.getSwing()),
      });
      this.nextGridTime += stepDuration(bpm);
      this.nextStep = (this.nextStep + 1) % STEP_COUNT;
      if (this.nextStep === 0) this.bar++;
    }
    return out;
  }
}
