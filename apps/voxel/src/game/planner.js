/**
 * The page's side of the planner worker (planner.worker.js): starting one, and the PlanScout a world uses to read natural plans without planning them on the page's thread.
 */
import {NATURAL} from "./structures/kinds.js";
import {cellsAround} from "./structures.js";
import {rectsOverlap} from "./structures/kit.js";
import {CS} from "./constants.js";
import {UNDERWORLD} from "./coasters/plan.js";
import {watchWorker} from "./health.js";
import {atLeast, ERA_OLD, ERA_UNDERWORLD} from "./world/era.js";
import {cellKeyOf, cellsInReach, reachOf, zoneCellsTouching} from "./world/designahead.js";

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

/** Blocks within which the nearest Underworld zone of any point lies: the zone of the point's own cell is inside that cell, which is UNDERWORLD.cell wide, so it is at most a diagonal (1.42 cells) away, and two cells reach it. Needed because the search loop must be finite before the first design is measured (a design takes unknown seconds then). */
const NEAREST_ZONE_REACH = 2 * UNDERWORLD.cell;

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
   * @param {number} [maxDesigners] - design workers at most (one design takes a minute of one thread; the cells in reach are designed side by side with more)
   */
  constructor(seed, makeWorker = () => startPlannerWorker("plan worker"), era = ERA_OLD, maxDesigners = 1) {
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
    /** The Underworld courses designed (ERA_UNDERWORLD): cell key "ix,iz" -> recipe (coasters/plan.js plan.recipe) or null (the cell stays empty). Handed to every worker with its jobs. */
    this.designs = new Map();
    /** The design workers (a minute-long design must not stand in front of the other questions; each holds its own terrain, about 250 MiB): `maxDesigners` at most, each started with a design asked. `designers`: [{worker, key}], key the cell it works on or null. `designing`: the keys being designed. `urgent`/`ahead`: cells [ix, iz] waiting, a column holds for the first, the player can reach the second. `longest`: seconds of the longest design so far, or null. */
    this.maxDesigners = maxDesigners; this.designers = []; this.designing = new Set(); this.urgent = []; this.ahead = []; this.longest = null;
    /** Called with (cell key, recipe) when a design finishes: the world hands the page's own terrain the recipe, so a Places search on the page replays it instead of designing it again. */
    this.onDesigned = null;
    /** What the zone lookups read (coasters/plan.js underworldZoneAt memoizes per object). */
    this.zoneGen = {seed, era};
  }

  /** Query. The finished designs as a plain table for a worker's message, or undefined before ERA_UNDERWORLD (a worker without a table designs in place, as it always did). */
  designTable() { return atLeast(this.zoneGen, ERA_UNDERWORLD) ? Object.fromEntries(this.designs) : undefined; }

  /**
   * Command (asks the design worker for cells not designed yet, nearest the front). Whether every Underworld cell whose zone touches a rectangle is designed: a chunk column (world.js) or a question about the column waits while it is false.
   *
   * @param {number[]} rect - [x0, z0, x1, z1] @returns {boolean} true when none is missing (always, before ERA_UNDERWORLD)
   */
  designed(rect) { return !atLeast(this.zoneGen, ERA_UNDERWORLD) || this.designedCells(zoneCellsTouching(this.zoneGen, rect)); }

  /** Command (asks the design worker for the cells not designed yet). Whether all of the Underworld cells [[ix, iz], ...] are designed. */
  designedCells(cells) {
    if (!atLeast(this.zoneGen, ERA_UNDERWORLD)) return true;
    const missing = cells.filter(([ix, iz]) => !this.designs.has(cellKeyOf(ix, iz)));
    for (const cell of missing) if (!this.designing.has(cellKeyOf(...cell)) && !this.urgent.some(([ix, iz]) => ix === cell[0] && iz === cell[1])) this.urgent.push(cell);
    if (missing.length) this.pump();
    return !missing.length;
  }

  /**
   * Command (asks the design worker). Sets the cells to design for the player's reach: the cells whose zone lies within what the player covers while one design runs (world/designahead.js reachOf), nearest first. Before the first design is measured only the nearest cell is asked.
   *
   * @param {number[]} pos - [x, z] the player @param {number} speed - blocks per second, the top speed of how the player moves now @param {number} ring - blocks to the farthest loaded column @param {number[]} [velocity] - [vx, vz] blocks per second the player moves at now: the cell it gets to first is designed first (designahead.js cellsInReach)
   */
  designAhead(pos, speed, ring, velocity = [0, 0]) {
    if (!atLeast(this.zoneGen, ERA_UNDERWORLD) || velocity === null) return; // null: the viewer's velocity is not measured yet (world.js velocityOf)
    const reach = this.longest === null ? NEAREST_ZONE_REACH : reachOf(speed, this.longest, ring), near = cellsInReach(this.zoneGen, pos, reach, velocity, ring).filter(({ix, iz}) => !this.designs.has(cellKeyOf(ix, iz)) && !this.designing.has(cellKeyOf(ix, iz)));
    this.ahead = (this.longest === null ? near.slice(0, this.designing.size === 0 ? 1 : 0) : near).map(({ix, iz}) => [ix, iz]); // before the first design is measured: the nearest cell, and nothing more while it runs
    this.pump();
  }

  /**
   * Command. Takes designs a former session saved (world/designstore.js) as finished: they are handed to the workers with their jobs and never designed again. Does not call `onDesigned` (the caller hands them to the page's terrain itself).
   *
   * @param {{[cell: string]: object|null}} saved - cell key to recipe
   */
  restore(saved) { for (const [key, recipe] of Object.entries(saved)) this.designs.set(key, recipe); }

  /** Command (posts to the design workers). Starts designs while a design worker is free: the cells a column holds for first, then the nearest the player can reach. */
  pump() {
    while (this.designing.size < this.maxDesigners) {
      const cell = this.urgent.shift() ?? this.ahead.shift();
      if (!cell) return;
      const key = cellKeyOf(...cell);
      if (this.designs.has(key) || this.designing.has(key)) continue;
      let entry = this.designers.find(d => d.key === null);
      if (!entry) { entry = {worker: this.makeWorker(), key: null}; entry.worker.onmessage = ({data}) => this.take(data, entry); this.designers.push(entry); }
      entry.key = key; this.designing.add(key);
      entry.worker.postMessage({type: "design", seed: this.seed, era: this.era, ix: cell[0], iz: cell[1]});
    }
  }

  /**
   * Command (sends a question for the cells it does not know yet). The cards of one natural kind in a list of cells, as planAt gives their plans.
   *
   * @param {string} kindName - "themepark", "wild", ...
   * @param {number[][]} cells - [[ix, iz], ...]
   * @returns {Array<object|null>|null} one card per cell (null for a cell without a plan), in order; null as a whole while the worker has not answered for every cell (ask again later)
   */
  cells(kindName, cells) {
    if (kindName === "underworld" && !this.designedCells(cells)) return null; // the cell is designed by the design worker first (a worker asked for its card would design it in front of its other questions)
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
    return this.cells(kindName, cellsAround(kind, rect, {seed: this.seed, era: this.era}))?.filter(Boolean) ?? null; // the seed and era are all a kind's zone needs (coasters/plan.js underworldZoneAt)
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
    if (!this.designed([cx * CS, cz * CS, cx * CS + CS - 1, cz * CS + CS - 1])) return null; // a column that touches the zone of a course not designed yet: asked when it is (the planner worker would design it in front of its other questions)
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
    const designs = this.designTable();
    this.worker.postMessage(designs ? {...message, designs} : message);
  }

  /** Command. Keeps the worker's answer (cards of cells, the data of a column: `type: "calm"`, or a finished design: `type: "design"`). */
  take(data, designer) {
    if (data.type === "design") {
      this.designs.set(cellKeyOf(data.ix, data.iz), data.recipe); this.designing.delete(designer.key); designer.key = null;
      this.onDesigned?.(cellKeyOf(data.ix, data.iz), data.recipe);
      this.longest = Math.max(this.longest ?? 0, data.seconds);
      this.pump();
    }
    else if (data.type === "calm") { const key = calmKey(data.cx, data.cz); this.calmColumns.set(key, data.info); this.asked.delete(key); }
    else for (const [ix, iz, card] of data.results) { this.cards.set(cellKey(data.kind, ix, iz), card); this.asked.delete(cellKey(data.kind, ix, iz)); }
    this.restIfIdle();
  }

  /** Command. Sets how long the worker may sit unused (see `idleMs`) and applies it now. */
  setIdle(ms) { this.idleMs = ms; this.restIfIdle(); }

  /** Command. When nothing is asked and an idle limit is set, stops the worker after `idleMs`; `ask` starts a new one. */
  restIfIdle() {
    clearTimeout(this.idleTimer);
    if ((this.worker || this.designers.length) && this.asked.size === 0 && Number.isFinite(this.idleMs)) this.idleTimer = setTimeout(() => {
      if (this.asked.size === 0) { this.worker?.terminate(); this.worker = null; }
      this.designers = this.designers.filter(d => { if (d.key !== null) return true; d.worker.terminate(); return false; }); // the designs stay in `designs`; a new design worker plans the places again
    }, this.idleMs);
  }

  /** Command. Ends the worker (the world is over). */
  stop() { clearTimeout(this.idleTimer); this.worker?.terminate(); this.worker = null; for (const d of this.designers) d.worker.terminate(); this.designers = []; this.designing.clear(); this.asked.clear(); }
}
