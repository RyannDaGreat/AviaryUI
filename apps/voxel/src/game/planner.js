/**
 * The page's side of the planner worker (planner.worker.js): starting one, and the PlanScout a world uses to read natural plans without planning them on the page's thread.
 */
import {NATURAL} from "./structures/kinds.js";
import {cellsAround} from "./structures.js";
import {rectsOverlap} from "./structures/kit.js";
import {watchWorker} from "./health.js";
import {ERA_OLD} from "./world/era.js";

/**
 * Command (starts a thread). Starts a planner worker; a script that does not load, or throws, becomes a fault on the page (health.js).
 *
 * @param {string} label - for the fault text, for example "launch yard worker"
 * @returns {Worker}
 */
export function startPlannerWorker(label) {
  const worker = new Worker(new URL("./planner.worker.js", import.meta.url), {type: "module"});
  watchWorker(worker, label); // no stall check: a plan is silent for as long as it takes
  return worker;
}

/** Query. The key of one cell of one kind. */
const cellKey = (kindName, ix, iz) => `${kindName}:${ix},${iz}`;

/** Pure function. The key of one chunk column's calm data (it cannot equal a cell key: no kind is called "calm"). @example calmKey(1, -2) // "calm:1,-2" */
const calmKey = (cx, cz) => `calm:${cx},${cz}`;

/**
 * A world's reader of natural plans from the planner worker. `plans` answers from what the worker has sent and asks for the rest, so a runtime that scans every
 * second gets its answer a scan or two later and never stalls the page. The worker starts with the first question (a world that never asks never starts one).
 */
export class PlanScout {
  /**
   * @param {number|string} seed - the world's seed
   * @param {() => Worker} [makeWorker] - starts the worker (tests give a stand-in)
   * @param {number} [era] - the world's era (world/era.js)
   */
  constructor(seed, makeWorker = () => startPlannerWorker("plan worker"), era = ERA_OLD) {
    this.seed = seed; this.era = era; this.makeWorker = makeWorker;
    this.worker = null;
    /** Milliseconds the worker may sit unused before it is stopped (the memory governor sets it: the worker holds about 250 MiB of its own terrain; the cards it sent stay here and it starts again when asked). Infinity: never. */
    this.idleMs = Infinity; this.idleTimer = 0;
    /** Cell key -> card or null (known) */
    this.cards = new Map();
    /** Column key -> the data of enemies/calm.js `calmColumn` (known). Small and kept for the world's life: a column is asked once. */
    this.calmColumns = new Map();
    /** Cell and column keys asked and not answered yet. */
    this.asked = new Set();
  }

  /**
   * Command (sends a question for the cells it does not know yet). The cards of one natural kind in a list of cells, as planAt gives their plans.
   *
   * @param {string} kindName - "themepark", "wild", ...
   * @param {number[][]} cells - [[ix, iz], ...]
   * @returns {Array<object|null>|null} one card per cell (null for a cell without a plan), in order; null as a whole while the worker has not answered for every cell (ask again later)
   */
  cells(kindName, cells) {
    const unknown = () => cells.filter(([ix, iz]) => !this.cards.has(cellKey(kindName, ix, iz)));
    const fresh = unknown().filter(([ix, iz]) => !this.asked.has(cellKey(kindName, ix, iz)));
    if (fresh.length) this.ask(kindName, fresh);
    if (unknown().length) return null; // (a worker answers later; a stand-in that answers at once is read here)
    return cells.map(([ix, iz]) => this.cards.get(cellKey(kindName, ix, iz)));
  }

  /**
   * Command (as `cells`). The cards of one natural kind in the cells around a rectangle.
   *
   * @param {string} kindName
   * @param {number[]} rect - [x0, z0, x1, z1] world blocks
   * @returns {object[]|null} the cards of the cells that hold a plan; null while the worker has not answered
   */
  plans(kindName, rect) {
    const kind = NATURAL.find(k => k.name === kindName);
    if (!kind) throw new Error(`PlanScout: no natural kind "${kindName}"`);
    return this.cells(kindName, cellsAround(kind, rect))?.filter(Boolean) ?? null;
  }

  /** Command. As `plans`, keeping the cards whose rectangle overlaps `rect` (the way plansOverlapping does). Null while the worker has not answered. */
  overlapping(kindName, rect) {
    return this.plans(kindName, rect)?.filter(card => rectsOverlap(card.rect, rect)) ?? null;
  }

  /**
   * Command (sends a question for a column not known yet). What decides whether a spot of one chunk column is calm (enemies/calm.js `calmColumn`: the calm structures that reach it
   * and the big-structure boxes in it), so that a hostile creature's spawn never plans structures on the page's thread (a cold cell takes seconds).
   *
   * @param {number} cx @param {number} cz - chunk column @param {object[]} extras - the world's structure requests
   * @returns {{calm: Array, vast: Array}|null} the data of `calmColumn`; null while the worker has not answered (ask again later)
   */
  calmColumn(cx, cz, extras) {
    const key = calmKey(cx, cz);
    if (this.calmColumns.has(key)) return this.calmColumns.get(key);
    if (!this.asked.has(key)) this.send(key, {type: "calm", seed: this.seed, era: this.era, extras, cx, cz});
    return null;
  }

  /** Command (starts the worker once). Sends a question for cells of a kind and remembers it. */
  ask(kindName, cells) {
    this.send(cells.map(([ix, iz]) => cellKey(kindName, ix, iz)), {type: "cards", seed: this.seed, era: this.era, kind: kindName, cells});
  }

  /** Command (starts the worker once). Posts a message and remembers the keys it asks about (`take` forgets them when the answer comes). @param {string|string[]} keys @param {object} message */
  send(keys, message) {
    if (!this.worker) {
      this.worker = this.makeWorker();
      this.worker.onmessage = ({data}) => this.take(data);
    }
    clearTimeout(this.idleTimer);
    for (const key of [keys].flat()) this.asked.add(key);
    this.worker.postMessage(message);
  }

  /** Command. Keeps the worker's answer (cards of cells, or the data of a column: `type: "calm"`). */
  take(data) {
    if (data.type === "calm") { const key = calmKey(data.cx, data.cz); this.calmColumns.set(key, data.info); this.asked.delete(key); }
    else for (const [ix, iz, card] of data.results) { this.cards.set(cellKey(data.kind, ix, iz), card); this.asked.delete(cellKey(data.kind, ix, iz)); }
    this.restIfIdle();
  }

  /** Command. Sets how long the worker may sit unused (see `idleMs`) and applies it now. */
  setIdle(ms) { this.idleMs = ms; this.restIfIdle(); }

  /** Command. When nothing is asked and an idle limit is set, stops the worker after `idleMs`; `ask` starts a new one. */
  restIfIdle() {
    clearTimeout(this.idleTimer);
    if (this.worker && this.asked.size === 0 && Number.isFinite(this.idleMs)) this.idleTimer = setTimeout(() => { if (this.asked.size === 0) { this.worker?.terminate(); this.worker = null; } }, this.idleMs);
  }

  /** Command. Ends the worker (the world is over). */
  stop() { clearTimeout(this.idleTimer); this.worker?.terminate(); this.worker = null; this.asked.clear(); }
}
