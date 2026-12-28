/**
 * The belt's texture sampler: the main-thread side of sampler.worker.js. One worker colours the cube faces of the bodies one after another, one job at a time:
 * a body asked for again while its first job still waits (the home cube, round a new launch anchor) has the waiting job replaced, so a ship that drifts while
 * it climbs never queues a pile of samplings of places it has left.
 */
import {watchWorker} from "../health.js";

/**
 * Pure function. The waiting jobs after a new one arrives: it takes the place of a waiting job for the same body, else it goes last.
 *
 * @param {Array<{bodyId: string}>} waiting
 * @param {{bodyId: string}} job
 * @returns {Array<{bodyId: string}>} a new list
 * @example queueJob([{bodyId: "home", anchor: [0, 0]}, {bodyId: "moon"}], {bodyId: "home", anchor: [300, 0]}) // [{bodyId: "home", anchor: [300, 0]}, {bodyId: "moon"}]
 * @example queueJob([], {bodyId: "moon"}) // [{bodyId: "moon"}]
 */
export function queueJob(waiting, job) {
  const i = waiting.findIndex(j => j.bodyId === job.bodyId);
  return i < 0 ? [...waiting, job] : waiting.map((j, k) => k === i ? job : j);
}

export class BodySampler {
  /** @param {(bodyId: string, face: number, data: Uint8Array) => void} onFace - called for every finished face, from the worker's message */
  constructor(onFace) {
    /** The job the worker is on (or null) and the jobs waiting for it. */
    this.running = null; this.waiting = [];
    /** The worker exists only while jobs are queued (it holds 24 MiB idle and spikes to 200 MiB while it samples: the memory ledger counts it, budget/): started by `next`, stopped when the queue is empty. */
    this.worker = null; this.onFace = onFace;
  }

  /** Command (starts a thread). Starts the worker. */
  start() {
    this.worker = new Worker(new URL("./sampler.worker.js", import.meta.url), {type: "module"});
    this.worker.onmessage = ({data}) => { if (data.done) { this.running = null; this.next(); } else this.onFace(data.bodyId, data.face, data.data); };
    watchWorker(this.worker, "belt texture worker", () => this.pending > 0);
  }

  /** Query. Jobs asked for and not yet done (the watchdog treats a busy worker that stays silent as stopped). */
  get pending() { return this.waiting.length + (this.running ? 1 : 0); }

  /**
   * Command. Queues a body's sampling.
   * @param {{bodyId: string, kind: "cube"|"home", seed: string, world?: string, anchor?: number[]}} job - see sampler.worker.js
   */
  request(job) { this.waiting = queueJob(this.waiting, job); this.next(); }

  /** Command. Hands the worker the next waiting job when it is free. */
  next() {
    if (this.running) return;
    if (!this.waiting.length) { this.worker?.terminate(); this.worker = null; return; } // nothing left to sample: the worker's memory goes back
    if (!this.worker) this.start();
    [this.running, ...this.waiting] = this.waiting;
    this.worker.postMessage(this.running);
  }

  /** Command. Stops the worker (results still on their way are dropped). */
  dispose() { this.worker?.terminate(); this.worker = null; }
}
