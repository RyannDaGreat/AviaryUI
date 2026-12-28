/*
  A timed sequence of boot (or shutdown) stages. Each stage has a name and a duration in ms (null = waits for
  next() — a log-in screen). A click or key skips to the next stage; Escape skips to the end. With fast boot, every
  timed stage lasts FAST_MS.
*/

const FAST_MS = 120;

export class Stages {
  index = $state(0);
  started = performance.now();

  /**
   * Args:
   *   stages ({name, ms}[]): in order
   *   fast (boolean): shorten every timed stage
   *   onstage ((name) => void): called as each stage starts
   *   ondone (() => void): called after the last stage
   */
  constructor(stages, {fast = false, onstage = () => {}, ondone}) {
    Object.assign(this, {stages, fast, onstage, ondone, timer: null, finished: false});
    this.enter(0);
  }

  /** Query. Name of the current stage. */
  get name() { return this.stages[this.index]?.name; }

  /** Query. 0..1 progress through the current stage (for progress bars). */
  progress(now) {
    const ms = this.duration(this.index);
    return ms ? Math.min(1, (now - this.started) / ms) : 0;
  }

  /** Pure function (of this sequence). Duration of stage i, shortened by fast boot. */
  duration(i) {
    const ms = this.stages[i].ms;
    return ms === null ? null : this.fast ? Math.min(ms, FAST_MS) : ms;
  }

  /** Command. Starts stage i, or finishes. */
  enter(i) {
    clearTimeout(this.timer);
    if (i >= this.stages.length) {
      if (!this.finished) { this.finished = true; this.ondone(); }
      return;
    }
    this.index = i;
    this.started = performance.now();
    this.onstage(this.stages[i].name);
    const ms = this.duration(i);
    if (ms !== null) this.timer = setTimeout(() => this.enter(i + 1), ms);
  }

  /** Command. Skips to the next stage. */
  next() { this.enter(this.index + 1); }

  /** Command. Skips to the stage with this name. */
  goto(name) { this.enter(this.stages.findIndex(stage => stage.name === name)); }

  /** Command. Skips every remaining timed stage up to the next waiting stage (or the end). */
  skipAll() {
    const wait = this.stages.findIndex((stage, i) => i > this.index && stage.ms === null);
    this.enter(wait >= 0 ? wait : this.stages.length);
  }

  /** Command. Stops the timers (the component went away). */
  stop() { clearTimeout(this.timer); this.finished = true; }
}
