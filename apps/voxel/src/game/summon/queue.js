/**
 * A work queue that spends a time budget per frame. Summoning a hundred tanks queues a hundred jobs; each frame runs jobs until the budget is used, so the game keeps drawing.
 */
export class SpawnQueue {
  /** @param {() => number} [clock] - milliseconds, monotonic (the test passes a fake one) */
  constructor(clock = () => performance.now()) { this.jobs = []; this.clock = clock; this.head = 0; }

  /** Query. How many jobs wait. */
  get length() { return this.jobs.length - this.head; }

  /** Command. Adds jobs (functions) to the end. @param {Array<() => void>} jobs */
  push(jobs) { for (const job of jobs) this.jobs.push(job); }

  /**
   * Command. Runs jobs in order until `budgetMs` of the clock is used. At least one job runs when any waits: a job that takes longer than the budget must still finish. A job that throws
   * stops the step and the error goes up (the job is dropped, the rest stay queued).
   *
   * @param {number} budgetMs
   * @returns {number} how many jobs ran
   */
  step(budgetMs) {
    const start = this.clock();
    let ran = 0;
    while (this.head < this.jobs.length) {
      const job = this.jobs[this.head++];
      ran++;
      try { job(); } finally { if (this.head === this.jobs.length) { this.jobs = []; this.head = 0; } }
      if (this.clock() - start >= budgetMs) break;
    }
    return ran;
  }
}
