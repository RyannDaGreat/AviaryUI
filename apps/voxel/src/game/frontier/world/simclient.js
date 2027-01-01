/**
 * The main-thread side of the Frontier sim worker (simworker.js): starts it, keeps the newest state, and turns the worker's messages
 * into callbacks and promises. The sim itself only ever runs in the worker, so the page never waits for a simulated year.
 *
 * Glossary: state = the worker's message {snap, people, events}; pending step = days asked for while an earlier step still runs (they are
 * added up and sent when it answers, so the worker never has a queue longer than one).
 */
import {PersonGone} from "../persongone.js";

export class SimClient {
  /**
   * @param {{onProgress: (year: number, years: number) => void, onState: (state: object) => void, onError: (text: string) => void}} hooks
   */
  constructor(hooks) {
    this.hooks = hooks;
    this.worker = new Worker(new URL("./simworker.js", import.meta.url), {type: "module"});
    this.worker.onmessage = ({data}) => this.receive(data);
    this.worker.onerror = e => hooks.onError(`worker failed: ${e.message}`);
    this.state = null; this.busy = true; this.pendingDays = 0; this.nextId = 1; this.waiting = new Map(); this.startResolve = null;
  }

  /** Command. Starts the pre-sim. `demo`: the world settings (demosim.js demoSettingsOf; undefined = the iteration default). @returns {Promise<object>} the first state (with presimMs) */
  start(iteration, seed, years, options = {}, demo) {
    return new Promise(resolve => { this.startResolve = resolve; this.worker.postMessage({kind: "start", iteration, seed, years, options, demo}); });
  }

  /** Command. Handles one worker message. */
  receive(m) {
    if (m.kind === "progress") this.hooks.onProgress(m.year, m.years);
    else if (m.kind === "state") {
      this.state = m; this.busy = false;
      this.startResolve?.(m); this.startResolve = null;
      this.hooks.onState(m);
      if (this.pendingDays > 0) this.step(0);
    } else if (m.kind === "result") { this.waiting.get(m.id)?.resolve(m.value); this.waiting.delete(m.id); }
    else if (m.kind === "error") {
      const w = this.waiting.get(m.id);
      if (w) { w.reject(m.gone ? new PersonGone(m.gone, m.text) : new Error(m.text)); this.waiting.delete(m.id); } else this.hooks.onError(m.text);
    }
  }

  /** Command. Asks for whole sim days; added to a step still running. */
  step(days) {
    this.pendingDays += days;
    if (this.busy || this.pendingDays < 1) return;
    const n = Math.floor(this.pendingDays);
    this.pendingDays -= n; this.busy = true;
    this.worker.postMessage({kind: "step", days: n});
  }

  /** Command. Runs a player or debug command in the sim. @returns {Promise<any>} the command's return, or rejects with the sim's error */
  command(cmd) { return this.ask({kind: "command", cmd}); }

  /** Command. Asks the worker for one person's full record with their story (personView of sim.person; v7 on). @returns {Promise<object>} or rejects with the sim's error */
  person(person) { return this.ask({kind: "person", person}); }

  /** Command. Posts a message that has an answer and waits for its result. */
  ask(message) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.waiting.set(id, {resolve, reject});
      this.worker.postMessage({...message, id});
    });
  }

  /** Query. Asks the worker a question about the sim's whole history (queries.js QUERIES). @param {string} name @param {object} [args] @returns {Promise<any>} the answer, or rejects with the worker's error */
  query(name, args) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.waiting.set(id, {resolve, reject});
      this.worker.postMessage({kind: "query", id, name, args});
    });
  }

  /** Command. Stops the worker. */
  dispose() { this.worker.terminate(); }
}
