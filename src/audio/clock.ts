import { stepDuration, swingOffset } from "../model/timing";
import { STEP_COUNT } from "../model/pattern";

export interface ScheduledStep {
  step: number;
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

  constructor(
    private readonly getBpm: () => number,
    private readonly getSwing: () => number,
    private readonly lookahead = 0.12,
  ) {}

  start(now: number): void {
    this.nextGridTime = now + 0.05;
    this.nextStep = 0;
  }

  pump(now: number): ScheduledStep[] {
    const out: ScheduledStep[] = [];
    // If the tab was asleep and we fell far behind, jump ahead instead of machine-gunning.
    if (this.nextGridTime < now - 0.2) this.nextGridTime = now + 0.01;
    while (this.nextGridTime < now + this.lookahead) {
      const bpm = this.getBpm();
      out.push({
        step: this.nextStep,
        time: this.nextGridTime + swingOffset(this.nextStep, bpm, this.getSwing()),
      });
      this.nextGridTime += stepDuration(bpm);
      this.nextStep = (this.nextStep + 1) % STEP_COUNT;
    }
    return out;
  }
}
