/**
 * Main-thread world: chunk columns (blocks in vertical sections, light), the worker pool that generates and meshes them,
 * edits, block access and ray casting. Rendering objects are made by the renderer from the mesh results this class emits.
 *
 * Streaming: columns within the view distance are generated whole for the surface band (y >= 0). The deep band (y < 0)
 * comes in slabs of DEEP_SLAB blocks, only within the vertical view around the eye. Mesh jobs cover runs of up to MESH_RUN
 * dirty sections with one section of margin above and below; the renderer gets every current section of a column at once.
 */
import {columnKey, columnFromKey} from "./world/columnkey.js";
import {CS, MAX_Y, SY_MIN, DEEP_SLAB, colIndex, sectionOf} from "./constants.js";
import {blocks, ID, OPAQUE, LIGHT_RGB, LIGHT_BLOCK, collisionBoxes} from "./blocks.js";
import {createTerrain} from "./terrain.js";
import {atLeast, ERA_OLD, ERA_UNDERWORLD} from "./world/era.js";
import {browserStorage, loadDesigns, saveDesigns} from "./world/designstore.js";
import {PlanScout} from "./planner.js";
import {setUnderworldDesigns, neverDesignHere} from "./coasters/plan.js";
import {watchWorker, reportFault} from "./health.js";
import {mark} from "./hangwatch/index.js";
import {PHASE} from "./hangwatch/phases.js";
import {oomText, arraysBytes, layerArrays, formatBytes} from "./memory.js";
import {shapeBoxesIn} from "./shapes/runtime.js";
import {Column, SLAB, DEEP_SLABS, cellOf, uniformSection, isShared} from "./column.js";
import {ALL_JOINED} from "./cull.js";
import {RW} from "./light.js";
import {SITE_STRIDE} from "./effects/sites.js";
import {packSecs, unpackSecs} from "./world/pack.js";
import {aheadFoci, lookAhead, corridorOf, departureGate, CORRIDOR_TIER, AHEAD_GEN_RING, AHEAD_MESH_RING} from "./world/lookahead.js";

/** Columns beyond viewDistance + this many are dropped from memory. */
const UNLOAD_MARGIN = 2;
/** Jobs a worker may hold at once (keeps it busy while results travel). */
const JOBS_PER_WORKER = 2;
/**
 * Milliseconds a frame may spend applying mesh results (at least one result, so the queue always drains). Applying one joins the
 * layers of the whole column and hands the geometry to the renderer: 1 to 2 ms at the surface, up to 15 ms in the crystal depths, where a
 * column holds 70000 vertices. A fixed count of 4 results made a 60 ms frame there; a time budget keeps the frame short and lets the
 * rest wait a frame or two.
 */
const MESH_APPLY_MS = 6;
/** Neighbours within this many blocks of an edit get re-meshed when the edit changes a light source or a see-through block. */
const LIGHT_REMESH_REACH = 14;
/** Neighbours within this many blocks of any edit are re-meshed (faces and ambient occlusion reach one block). */
const EDIT_REMESH_REACH = 1;
/** A ray that passed through a block without a collision box (a plant) goes on from this far (blocks) beyond the hit, so it does not hit the same block twice. */
const PASS_EPSILON = 0.001;
/** Most sections in one mesh job (the job's region adds one section of margin above and below, so it stays near the 2.1 size of 128 layers). */
const MESH_RUN = 8;
/** The deep band is meshed this far above and below the eye at least (else the horizontal view distance in blocks). */
const DEEP_VIEW_MIN = 48;
/** Deep slabs are loaded this many blocks past the meshed range (a mesh job needs a section of margin, and one more slab keeps loading ahead of a moving eye). */
const DEEP_LOAD_MARGIN = DEEP_SLAB;
/** Deep slabs farther than the loaded range plus this are dropped from memory (a gap so a player bobbing at a boundary does not reload them). */
const DEEP_UNLOAD_MARGIN = 2 * DEEP_SLAB;
/** Deep slabs dropped per update. A climbing eye leaves a slab in every loaded column at the same moment (about 350 geometries); dropping all in one frame is a 150 ms hitch, and the rest go on the next updates. */
const DEEP_DROPS_PER_UPDATE = 16;
/** Blocks taken off the distance of the blocks a mesh needs (generation, deep slabs), so that on a tie they go before the mesh. */
const TIE_FIRST = 0.5;
/** Blocks above and below a route point that are loaded and built for the ride: shownAt asks for the section of the point and one on either side, which reach up to two sections less a block from it (a shorter reach left those sections dirty for ever, and a ride waiting for them stood still). */
const AHEAD_REACH = 2 * CS;
/** Bytes a column of the corridor takes packed (world/pack.js), measured over the whole hell coaster corridor (agents/reports/hellcoaster295.md: 5.7 KiB of 120 KiB raw; rounded up): what a corridor's size is worked out from. */
const COLUMN_PACKED_BYTES = 6 * 1024;
/** Milliseconds of an update spent packing columns of the shelf (at least one column an update): packing one takes about 2 ms, and a frame has to stay far under its 16 ms. */
const PACK_MS_PER_UPDATE = 3;
/** The estimate of the work left for a corridor is the smoothed job time of the jobs so far: a jump in it (a deep layer that costs more than the layers before) must not make a departure unsafe, so the estimate is taken this much times higher. */
const DEPARTURE_MARGIN = 1.25;
/** How much one finished job moves the smoothed job time (world.jobMs): the last ten or so jobs count. */
const JOB_MS_SMOOTHING = 0.1;
/** Stand-in block for cells of a deep slab that is not loaded, in the copies sent to a mesh job: opaque, so no face is made against unknown rock. */
const UNLOADED_FILL = "stone";

/**
 * Columns within this many columns of the eye (in x or z) keep the copy of their mesh layers (`meshSecs`) that a re-merge of the column
 * starts from. Farther out the copy is dropped once the merged geometry has gone to the renderer. A built-up column holds about 1.5 MiB of
 * layers: all of them kept were 1.5 GiB at view distance 16 (1225 columns), a third of a gigabyte more at every step. A far column that changes
 * later (`evicted`) is meshed again in whole, so it costs a little more work then, and nothing while it stays as it is.
 */
const KEEP_LAYERS_RING = 4;
/** The columns are checked for layers to drop every this many updates (a player walking away leaves columns behind the ring). */
const EVICT_EVERY_UPDATES = 30;
/** A job that takes this long (milliseconds) is logged with its kind and column (the worker logs it too). */
const LONG_JOB_MS = 5000;
/** After a worker is out of memory, no new jobs are sent for this long (the failed job is sent again after it; at once it would fail the same way). */
const OOM_PAUSE_MS = 10000;

/** Cores assumed when the browser does not say (navigator.hardwareConcurrency is missing in some browsers). */
const CORES_UNKNOWN = 4;

/**
 * JavaScript heap (MiB) of one Chromium renderer process in all: every page in the process and all their workers share one heap of about
 * 4 GiB, not one each. Measured (agents/.scratchpad/voxel23r/cage.cjs, workers that each hold a fixed heap): 16 workers holding 3919 MiB
 * in all, 48 holding 2172 and 64 holding 1564 ran; 48 holding about 4700 and 20 holding about 4900 crashed the tab. The count does not
 * matter, the sum does. A page left for another one in the same tab stays in the process, frozen in the back/forward cache, with its
 * workers: title screen then a demo in the same tab crashed with "V8 javascript OOM" (46 worker threads in one renderer), so the page
 * stops its world, and with it all workers, on pagehide (ui/App.svelte pageHidden; agents/.scratchpad/voxel23fix/navmem.cjs).
 */
const TAB_HEAP_MIB = 4096;
/** Heap (MiB) of the page itself at its largest, measured in the deep cave case (agents/.scratchpad/voxel23r/measure.cjs). */
const PAGE_HEAP_MIB = 850;
/** Heap (MiB) a page frozen in the back/forward cache keeps once pagehide has stopped its world: the live heap after garbage collection
 * was 35 (title), 48 (Gnome Crossing) and 45 (deep mine) (agents/.scratchpad/voxel23fix/residual.cjs). One such page is counted: the
 * one the player came from. */
const FROZEN_PAGE_HEAP_MIB = 48;
/** Peak heap (MiB) of one world worker while a world loads, and of the other workers together: far land 50, light 23, two assembly
 * meshers of 28 each, and the belt's texture worker 88 (agents/.scratchpad/voxel23r/memworkers.cjs and agents/.scratchpad/voxel23fix/workerheaps.cjs, CDP
 * Runtime.getHeapUsage of every worker in the sky island and airship demos). A world worker grew from 154 to 194 as generators were added (owner msg 293: the page
 * crashed with "V8 javascript OOM" coming down from space into the home world, where 20 workers held 1.9 to 2.3 GiB and the page 0.2 to 0.5; 11 workers on the same
 * descent never crashed, 20 crashed 4 times in 5: agents/.scratchpad/space290/landing_check.cjs).
 * It grew again: on 2026-12-26 the built 2.3.18 page crashed 3 times in 3 (V8 javascript OOM, 2 s after a world started) on a 64-core machine with 15 world workers, and not on 8 cores with 7.
 * Per-worker heap while a world loaded (CDP Runtime.getHeapUsage, apps/voxel/tests/workerheap.cjs, 8 cores, 3 runs): era 1 peak 231 MiB, era 5 peak 360 MiB (200 to 217 once settled).
 * 360 is the worst seen, as the rule above says; the pool is 8 on a 64-core machine and 7 on 8 cores. */
const WORLD_WORKER_HEAP_MIB = 360, OTHER_WORKERS_HEAP_MIB = 129 + 88;
/** Bytes in a MiB (performance.memory counts in bytes). */
const MIB = 1048576;

/**
 * Pure function. How many world workers fit in the process's heap (TAB_HEAP_MIB) next to the page, the page frozen before it and the other workers, given what one of them holds.
 * More crash the tab: 63 workers crashed it every time, and at 31 the heaps summed to 4181 MiB and in one of two runs of a light test 10 workers died and the page hung. Never more
 * than one per core but one (the core left over runs the page itself: the game step and the draw calls), and at least one, because the world is generated and meshed only in workers.
 * Time until the near square of view distance 7 is meshed: 3 workers 137 s, 7: 61 s, 16: 32 s, 24: 27 s, 31: 23 s.
 *
 * What a worker holds is a measured constant (WORLD_WORKER_HEAP_MIB), not read at run time: performance.memory does not exist in workers (checked in headless Chromium, where the
 * page's own reads 10 MB steps and says a 3586 MiB limit that the measured 3919 MiB of workers went past), and measureUserAgentSpecificMemory needs a page that is cross-origin
 * isolated. What the page can see it counts (adaptPool): its own heap, and a worker that could not allocate.
 *
 * @param {number|undefined} cores - navigator.hardwareConcurrency
 * @param {number} perWorkerMiB - heap of one world worker (MiB)
 * @param {number} pageMiB - heap of the page (MiB): at least its worst case
 * @returns {number}
 * @example workersFitting(64, 194, 850) // 15
 * @example workersFitting(64, 194, 1300) // 13 (a page that has grown takes workers' room)
 * @example workersFitting(8, 194, 850) // 7
 * @example workersFitting(64, 5000, 850) // 1
 */
export const workersFitting = (cores, perWorkerMiB, pageMiB) =>
  Math.max(1, Math.min((cores ?? CORES_UNKNOWN) - 1, Math.floor((TAB_HEAP_MIB - pageMiB - FROZEN_PAGE_HEAP_MIB - OTHER_WORKERS_HEAP_MIB) / perWorkerMiB)));

/**
 * Pure function. How many world workers to start: as many as fit when each holds its worst measured heap (WORLD_WORKER_HEAP_MIB) beside the page at its worst.
 * @param {number|undefined} cores - navigator.hardwareConcurrency
 * @example worldWorkers(8) // 7
 * @example worldWorkers(1) // 1
 * @example worldWorkers(undefined) // 3
 * @example worldWorkers(64) // 8
 */
export const worldWorkers = cores => workersFitting(cores, WORLD_WORKER_HEAP_MIB, PAGE_HEAP_MIB);

/**
 * MiB that performance.memory.usedJSHeapSize counts beyond the page's own V8 heap, besides the typed arrays the world holds: the browser's objects for the page (DOM of the UI, canvases, decoded
 * images). Measured (agents/.scratchpad/pageheap295/metrics.cjs, built page, headless Chromium): the title screen reads 125 MiB where the V8 heap (CDP Runtime.getHeapUsage) is 71.
 * The reading is also not the page alone: it is the heap of the renderer's main thread, so every page of the tab kept in the back/forward cache counts (shared_isolate.cjs, nav_heap.cjs).
 */
const BROWSER_EXTRA_MIB = 54;

/**
 * Pure function. The page's own V8 heap (MiB), estimated from what the browser reports: performance.memory.usedJSHeapSize also counts array buffers (here the block, light and mesh arrays of
 * the world, 80 MiB at view distance 7: world.memory) and the browser's own objects for the page (BROWSER_EXTRA_MIB). Only the V8 heap counts against the process's ~4 GiB (TAB_HEAP_MIB):
 * array buffers live outside it. Never below zero.
 * @param {number} reportedMiB - performance.memory.usedJSHeapSize in MiB
 * @param {number} arraysMiB - typed arrays the world holds on this thread, MiB (World.memory)
 * @example pageHeapMiB(300, 80) // 166 (a running world at view distance 7: the browser says 300, V8 holds about 90)
 * @example pageHeapMiB(125, 0) // 71 (the title screen)
 * @example pageHeapMiB(20, 80) // 0
 */
export const pageHeapMiB = (reportedMiB, arraysMiB) => Math.max(0, reportedMiB - arraysMiB - BROWSER_EXTRA_MIB);

/**
 * Pure function. The one line the console gets when the pool is cut: what it was, what it is now, which limit asked for it and what the numbers were. Plain words: no worker ran out of
 * memory unless it says so.
 * @param {{from: number, to: number, pageMiB: number, reportedMiB: number, cap: number}} s - pool before and after, the page's estimated V8 heap, the browser's reading, the cap a failed allocation left (Infinity: none)
 * @example poolShrinkText({from: 8, to: 7, pageMiB: 960, reportedMiB: 1200, cap: Infinity}) // "world workers: 8 -> 7. This page's JavaScript heap is about 960 MiB (the browser reports 1200 MiB), more than the 850 MiB the pool leaves for it, so one world worker was stopped to keep the tab under its 4096 MiB memory limit. No world worker has run out of memory."
 */
export const poolShrinkText = ({from, to, pageMiB, reportedMiB, cap}) => {
  const why = cap <= to ? `A world worker ran out of memory earlier, so the pool is capped at ${cap}.` : "No world worker has run out of memory.";
  const over = pageMiB > PAGE_HEAP_MIB ? `This page's JavaScript heap is about ${pageMiB.toFixed(0)} MiB (the browser reports ${reportedMiB.toFixed(0)} MiB), more than the ${PAGE_HEAP_MIB} MiB the pool leaves for it, so ` : "";
  return `world workers: ${from} -> ${to}. ${over}${from - to === 1 ? "one world worker was" : `${from - to} world workers were`} stopped to keep the tab under its ${TAB_HEAP_MIB} MiB memory limit. ${why}`;
};

/** The pool is looked at again every this many updates of the world. */
const ADAPT_EVERY_UPDATES = 60;

export {columnKey, columnFromKey}; // world/columnkey.js: the column's number, with its reach and its limit

/**
 * Pure function. Plain words for the jobs a worker holds, for the watchdog's message: the oldest job, how long it has run, how many are in flight,
 * and the last error the worker raised (an error event means the worker is alive but a job threw; none means it just did not answer).
 *
 * @param {Map<number, {type: string, cx: number, cz: number, t0: number}>} jobs - in flight, in the order they were sent
 * @param {number} now - milliseconds, the clock `t0` was taken from
 * @param {string|null} lastError - the worker's last error event message
 * @returns {string}
 *
 * @example describeJobs(new Map([[7, {type: "mesh", cx: 3, cz: -4, t0: 1000}], [8, {type: "gen", cx: 4, cz: -4, t0: 2000}]]), 36000, null) // "oldest of 2 jobs in flight: mesh for column 3, -4, running 35 s; the worker raised no error"
 * @example describeJobs(new Map(), 5, "RangeError: Array buffer allocation failed") // "no job in flight; last error of the worker: RangeError: Array buffer allocation failed"
 */
export function describeJobs(jobs, now, lastError) {
  const error = lastError ? `last error of the worker: ${lastError}` : "the worker raised no error";
  if (!jobs.size) return `no job in flight; ${error}`;
  const [oldest] = jobs.values();
  return `oldest of ${jobs.size} ${jobs.size === 1 ? "job" : "jobs"} in flight: ${oldest.type} for column ${oldest.cx}, ${oldest.cz}, running ${Math.round((now - oldest.t0) / 1000)} s; ${error}`;
}

/**
 * Pure function. Splits sorted section indexes into runs of consecutive indexes, each at most `max` long.
 * @param {number[]} list - ascending section indexes
 * @param {number} max
 * @returns {Array<[number, number]>} [first, last] (inclusive)
 * @example sectionRuns([0, 1, 2, 5, 6], 2) // [[0, 1], [2, 2], [5, 6]]
 */
export function sectionRuns(list, max) {
  const runs = [];
  for (const sy of list) {
    const last = runs[runs.length - 1];
    if (last && sy === last[1] + 1 && sy - last[0] < max) last[1] = sy; else runs.push([sy, sy]);
  }
  return runs;
}

/**
 * Pure function. The deep slabs (index from the world floor) that overlap the world y range lo..hi (inclusive), within the deep band.
 * @example slabsIn(-70, -1, -1024, 64) // [14, 15]
 */
export function slabsIn(lo, hi, minY, slab) {
  const out = [], first = Math.max(0, Math.floor((lo - minY) / slab)), last = Math.min(-minY / slab - 1, Math.floor((hi - minY) / slab));
  for (let k = first; k <= last; k++) out.push(k);
  return out;
}

/** Seconds the viewer's velocity is measured over, for the order the Underworld courses are designed in (velocityOf). Invented, not approved by the owner: a second or two smooths a frame's jitter and still follows a turn. */
const VELOCITY_WINDOW_S = 2;

/** The World methods that are handed around as plain functions and so are bound in the constructor (see there). */
const PASSED_AROUND = ["getBlock", "setBlock", "getLight", "topY", "readyAt", "shownAt"];

export class World {
  /**
   * @param {object} opts
   * @param {number|string} opts.seed
   * @param {number} [opts.era] - the world era (world/era.js); a world made before eras is ERA_OLD
   * @param {Array<object>} [opts.extras] - structure requests (see structures.js)
   * @param {Map<number, Map<number, number>>} [opts.edits] - saved edits by column key then cell index (colIndex: (y * 16 + z) * 16 + x, negative below y = 0)
   * @param {number} [opts.workers] - worker count
   * @param {number} [opts.designers] - design workers at most for the Underworld courses (planner.js PlanScout)
   * @param {{getItem: Function, setItem: Function}|null} [opts.designStore] - where finished Underworld designs are kept (a Storage); default the browser's, null for none
   * @param {(spawns: object[], column: Column) => void} [opts.onSpawns] - creature spawns from structures
   */
  constructor({seed, era = ERA_OLD, extras = [], edits = new Map(), workers = 3, designers = 1, designStore, onSpawns = () => {}}) {
    this.seed = seed;
    this.era = era;
    this.extras = extras;
    this.edits = edits;
    this.onSpawns = onSpawns;
    this.terrain = createTerrain(seed, era);
    /** Reads natural plans from the planner worker for the runtimes that scan for structures near the player (themepark/runtime.js, music/scene.js), so the page never plans them itself. */
    this.scout = new PlanScout(seed, undefined, era, designers);
    /** Where the finished Underworld designs are kept between sessions (world/designstore.js): the browser's storage in a world that has Underworld courses, else none. A test gives its own. */
    this.designStore = designStore !== undefined ? designStore : atLeast({era}, ERA_UNDERWORLD) ? browserStorage() : null;
    this.scout.onDesigned = (key, recipe) => { setUnderworldDesigns(this.terrain, {[key]: recipe}); saveDesigns(this.designStore, seed, era, this.scout.designs); }; // the page's terrain replays a finished Underworld design (a Places search) instead of designing it again
    if (atLeast({era}, ERA_UNDERWORLD)) { neverDesignHere(this.terrain, (ix, iz) => this.scout.designedCells([[ix, iz]])); const saved = loadDesigns(this.designStore, seed, era); this.scout.restore(saved); setUnderworldDesigns(this.terrain, saved); } // the page's thread never designs a course: a cell the design worker has not handed over is an error here (coasters/plan.js) // the designs of an earlier session of this world: replayed, not designed
    /** Lowest y with blocks: the deep band's floor, or 0 for a world without one (an Age). Below it everything reads as bedrock. */
    this.minY = this.terrain.minY ?? 0;
    /** @type {Map<number, Column>} */
    this.columns = new Map();
    this.viewDistance = 6;
    this.center = {cx: 0, cz: 0};
    /** Places besides the eye's that keep their columns loaded and meshed (`pin`): key -> {cx, cz, y, r}. The Tardis keeps the room behind its door and the land in front of it loaded this way, so a portal shows a place that is already there. */
    this.pins = new Map();
    /** The route a ride will follow, from the viewer on (setAhead), as places for `foci`. */
    this.ahead = []; this.aheadFoci = [];
    /** The corridor of a whole route that is kept loaded (setCorridor): {id, cols (corridorOf), byKey, cursor, length, wanted}, or null. */
    this.corridor = null;
    /** Columns that went out of range, their blocks kept for the way back (shelve): key -> {state, bytes}, oldest first; `shelfBytes` the bytes they hold. */
    this.shelf = new Map(); this.shelfBytes = 0; this.unpacked = []; // keys of the shelf's raw entries, in the order they came (packSome)
    /** Milliseconds a worker takes for a job of each kind ("gen", "deep", "mesh"), smoothed over the jobs that finished: what the look-ahead along a ride is worked out from (lookAheadFor). Missing until the first job of the kind. */
    this.jobMs = {};
    this.eyeY = 0;
    this.nextId = 1;
    this.results = [];
    this.listeners = {mesh: [], unload: [], block: [], gen: [], ready: [], deep: []};
    this.painting = 0; // depth of setBlock calls with record false whose listeners are running (see setBlock)
    /** @type {Map<string, number[]>} light sources that are not blocks, by owner: flat [x, y, z, rgb, ...] (setLamps) */
    this.lamps = new Map();
    /** @type {Set<string>} "cx,sy,cz" of every section holding a lamp (settledSection) */
    this.lampSecs = new Set();
    /** Set by the light engine: (lo, hi, out) pushes the boxes of moving platforms and piston heads that touch a region. */
    this.extraBoxes = null;
    /** @type {((x: number, y: number, z: number, id: number, old: number) => void) | null} called for every recorded block change (online play) */
    this.onEdit = null;
    /** `designHeldColumns` and `designHeldMs`: columns held back for an Underworld course not yet designed (update) and the milliseconds they were held; `designedHere*`: what the workers designed themselves because the table lacked the cell (zero when designing ahead keeps up). */
    this.stats = {genJobs: 0, deepJobs: 0, meshJobs: 0, pending: 0, shelved: 0, designHeldColumns: 0, designHeldMs: 0, designedHereMs: 0, designedHereCells: []};
    /** The top speed (blocks per second) of how the viewer moves now, set by the game (game.js): how far ahead the Underworld courses are designed (planner.js designAhead). 0: only the zones the loaded ring touches. */
    this.topSpeed = 0;
    /** The viewer's velocity [vx, vz] (blocks per second) and where it was last measured from (velocityOf). */
    this.velocity = null; this.velocityFrom = null;
    /** Grows whenever blocks, face joins or geometry of any section change: the cave culling (cull.js) walks again then. */
    this.cullVersion = 0;
    this.lastLookup = {key: NaN, col: null};
    /** Most workers this machine has shown it can hold: lowered by a worker that cannot allocate (onOom), and by a page that has grown past its reserve (adaptPool). */
    this.workerCap = Infinity;
    /** The most world workers the memory governor allows (budget/tiers.js `workers`), and how many columns round the eye keep their mesh copies (`keepRing`). */
    this.governorCap = Infinity; this.keepRing = KEEP_LAYERS_RING;
    /** The smallest pool size the console has been told about (adaptPool): a smaller one is told again. */
    this.poolTarget = Infinity;
    this.workersStarted = 0;  // workers whose modules have loaded (each says "started" once): the loading bar counts them (loadphases.js)
    this.pool = Array.from({length: workers}, () => this.makeWorker(0));
    this.updates = 0; this.pausedUntil = 0;
    // The readers and writers that systems hand to helpers as plain functions (blockedBetween(world.getBlock, ...), a test's `{getBlock}` stand-in) are bound once here: an unbound one reads `this.minY` of undefined (it crashed the builders in the browser while stand-in worlds in tests hid it).
    for (const name of PASSED_AROUND) this[name] = this[name].bind(this);
  }

  /**
   * Command (starts a thread). Starts one world worker, wires its answers and its watchdog, and returns its pool entry: `busy` jobs in flight,
   * `jobs` what they are (kind, column, when they started: the watchdog says which one stopped answering), `held` what the worker keeps
   * between jobs (bytes, from its last answer), `restarts` how many times this place in the pool was restarted.
   */
  makeWorker(restarts) {
    const worker = new Worker(new URL("./worker.js", import.meta.url), {type: "module"});
    const entry = {worker, busy: 0, jobs: new Map(), held: {scratch: 0, builders: 0}, restarts, lastError: null};
    worker.onmessage = e => this.onWorkerMessage(entry, e.data);
    worker.addEventListener("error", e => { entry.lastError = e.message || "its script did not load or threw before starting"; });
    entry.unwatch = watchWorker(worker, "world mesh worker", () => entry.busy > 0, {describe: () => describeJobs(entry.jobs, performance.now(), entry.lastError), onStall: why => this.restartWorker(entry, why)});
    return entry;
  }

  /** Command. A message of a worker: "started", an answer (queued for the main thread to apply), or "oom" (a job the worker had no memory for). */
  onWorkerMessage(entry, r) {
    if (r.type === "started") { this.workersStarted++; return; }
    if (r.type === "beat") return; // a sign of life: health.js watchWorker has already counted it
    const job = entry.jobs.get(r.id);
    entry.busy--; entry.jobs.delete(r.id);
    if (r.held) entry.held = r.held;
    if (r.designedHere) { this.stats.designedHereMs += r.designedHere.ms; this.stats.designedHereCells.push(...r.designedHere.cells); console.warn(`world worker: designed Underworld cell(s) ${r.designedHere.cells} itself in ${r.designedHere.ms} ms (the page had not designed them ahead)`); }
    if (r.type === "oom") { this.onOom(entry, r, job); return; }
    if (r.ms > LONG_JOB_MS) console.warn(`world mesh worker: ${r.type} job for column ${r.cx}, ${r.cz} took ${(r.ms / 1000).toFixed(1)} s`);
    if (r.ms !== undefined) this.jobMs[r.type] = this.jobMs[r.type] === undefined ? r.ms : this.jobMs[r.type] + JOB_MS_SMOOTHING * (r.ms - this.jobMs[r.type]);
    this.results.push(r);
  }

  /**
   * Command (stops a thread). Gives the pool back the workers the heap no longer holds: the process's heap is shared (TAB_HEAP_MIB), the page may grow past the reserve counted
   * for it (PAGE_HEAP_MIB: measured, in the deepest cave; compared with the V8 heap estimated by pageHeapMiB, not with the browser's reading, which also counts arrays and the pages left in the tab) and
   * a worker that could not allocate has shown the pool is too big (workerCap). One idle worker is stopped per call; with every worker busy the next call tries again. The pool is never grown again:
   * a count of workers that crashes the tab cannot be tried to find the edge. The console says it once for every new, smaller size the pool is cut to (poolShrinkText), not for every worker stopped,
   * and the game does not: a smaller pool shows only as slower loading at the edge of the view, and nothing the player can act on.
   */
  adaptPool() {
    const reported = (performance.memory?.usedJSHeapSize ?? 0) / MIB, mem = this.memory(),
      page = Math.max(PAGE_HEAP_MIB, pageHeapMiB(reported, (mem.blocks + mem.light + mem.layers + mem.sites + mem.shelf) / MIB));
    const target = Math.min(this.workerCap, this.governorCap, workersFitting(navigator.hardwareConcurrency, WORLD_WORKER_HEAP_MIB, page));
    if (target >= this.pool.length) return;
    if (target < this.poolTarget) { console.info(poolShrinkText({from: this.pool.length, to: target, pageMiB: page, reportedMiB: reported, cap: this.workerCap})); this.poolTarget = target; }
    const idle = this.pool.findLast(w => w.busy === 0);
    if (!idle) return;
    idle.unwatch(); idle.worker.terminate(); this.workersStarted--;
    this.pool.splice(this.pool.indexOf(idle), 1);
  }

  /**
   * Command (starts a thread). Replaces a worker that stopped answering: the old one is stopped, a new one takes its place in the pool, and the
   * jobs the old one held are asked for again. Loud: the page shows the reason.
   */
  restartWorker(entry, why) {
    entry.unwatch(); entry.worker.terminate();
    this.workersStarted--; // the new worker says "started" again
    this.requeue(entry.jobs);
    this.pool[this.pool.indexOf(entry)] = this.makeWorker(entry.restarts + 1);
    reportFault("error", `${why}. The worker was restarted (restart ${entry.restarts + 1}) and its jobs were sent again.`);
  }

  /** Command. Makes the columns of jobs that will never be answered ask for them again. @param {Map<number, object>} jobs - a worker's jobs (see `sendJob`) */
  requeue(jobs) {
    for (const [id, job] of jobs) {
      const col = this.column(job.cx, job.cz);
      if (!col) continue;
      if (job.type === "gen") col.requested = false;
      else if (job.type === "deep") { if (col.deep[job.k] === SLAB.ASKED) col.deep[job.k] = SLAB.NONE; }
      else for (let sy = job.lo; sy <= job.hi; sy++) if (col.jobOf.get(sy) === id) { col.jobOf.delete(sy); col.dirty.add(sy); }
    }
  }

  /**
   * Command. A worker could not allocate for a job even after giving back its scratch arrays and trying again: the page says so, the main
   * thread gives back the mesh layers it keeps near no one, the job is asked for again, and no job is sent for OOM_PAUSE_MS.
   */
  onOom(entry, r, job) {
    const freed = this.evictLayers(0);
    reportFault("error", `${oomText({...r, label: "world mesh worker"})} (the page gave back ${formatBytes(freed)} of mesh copies)`);
    if (job) this.requeue(new Map([[r.id, job]]));
    this.pausedUntil = performance.now() + OOM_PAUSE_MS;
    this.workerCap = Math.max(1, this.pool.length - 1); // this machine cannot hold this many workers' arrays: one less (adaptPool)
  }

  /**
   * Query. Memory of the world: typed array bytes the columns hold on this thread (blocks, light, the mesh layers kept for a re-merge, effect sites),
   * what the workers hold and what is on its way to them. A column's shared uniform sections count once.
   * @returns {{columns: number, blocks: number, light: number, layers: number, sites: number, workers: {held: number, queued: number, count: number}}}
   */
  memory() {
    const seen = new Set(), out = {columns: this.columns.size, blocks: 0, light: 0, layers: 0, sites: 0, shelf: this.shelfBytes};
    const count = arrays => { let n = 0; for (const a of arrays) if (a && !seen.has(a.buffer)) { seen.add(a.buffer); n += a.buffer.byteLength; } return n; };
    for (const col of this.columns.values()) {
      out.blocks += count(col.secs); out.light += count(col.light); out.layers += count(layerArrays(col.meshSecs.values())); out.sites += count(col.sites.values());
    }
    let held = 0, queued = 0;
    for (const w of this.pool) { held += w.held.scratch + w.held.builders; for (const j of w.jobs.values()) queued += j.bytes; }
    return {...out, workers: {held, queued, count: this.pool.length}};
  }

  /** Command. Registers a callback: "mesh" (column, result) after a mesh job lands, "unload" (column), "block" (x, y, z, oldId, newId, record) after setBlock changes a block (record: a real edit, false for the painters of generated things), "gen" (column) when generated surface blocks arrive (before saved edits), "ready" (column) once edits are applied, "deep" (column, y0, y1) once a deep slab and its edits are in */
  on(type, fn) { this.listeners[type].push(fn); }

  /** Query. Column at world column coordinates, or undefined. */
  column(cx, cz) {
    const key = columnKey(cx, cz);
    if (key === this.lastLookup.key) return this.lastLookup.col;
    const col = this.columns.get(key);
    this.lastLookup = {key, col};
    return col;
  }

  /** Query. The vertical view in blocks: how far above and below the eye the deep band is meshed. */
  verticalView() { return Math.max(DEEP_VIEW_MIN, this.viewDistance * CS); }

  /**
   * Query. The block id at a world position. Unloaded cells (a column not generated, a deep slab not loaded) read as -1
   * (physics treats that as solid); below the world floor bedrock, above the sky ceiling air.
   * @param {number} x @param {number} y @param {number} z - integer world coordinates
   * @returns {number}
   */
  getBlock(x, y, z) {
    if (y < this.minY) return ID.bedrock;
    if (y >= MAX_Y) return 0;
    const col = this.column(x >> 4, z >> 4);
    if (!col || !col.ready || (y < 0 && !col.hasY(y))) return -1;
    const s = col.secs[(y >> 4) - SY_MIN];
    return s ? s[cellOf(x & 15, y, z & 15)] : 0;
  }

  /**
   * Query. Light at a world position as {sky, block, r, g, b} (0..15): r, g, b are the three block light channels (rgblight.js), `block`
   * the brightest of them (rules that want one number: spawning, growth, readouts). Where no mesh job has lit a cell yet: full sky over the
   * column's opaque top, dark under it.
   */
  getLight(x, y, z) {
    if (y >= MAX_Y) return {sky: 15, block: 0, r: 0, g: 0, b: 0};
    if (y < this.minY) return {sky: 0, block: 0, r: 0, g: 0, b: 0};
    const col = this.column(x >> 4, z >> 4);
    if (!col || !col.ready) return {sky: 15, block: 0, r: 0, g: 0, b: 0};
    const l = col.light[(y >> 4) - SY_MIN];
    if (l) { const v = l[cellOf(x & 15, y, z & 15)], r = (v >> 8) & 15, g = (v >> 4) & 15, b = v & 15; return {sky: v >> 12, block: Math.max(r, g, b), r, g, b}; }
    return {sky: y > col.opaqueTop[(z & 15) * CS + (x & 15)] ? 15 : 0, block: 0, r: 0, g: 0, b: 0};
  }

  /**
   * Query. Whether getLight at a cell reads light a mesh job computed (or a section that needs none: settledSection), not the "unlit" rule. False for a column that is not loaded and for a section no job has lit yet.
   * Villagers read light through this (frontier/world/lightread.js): an unlit section is UNKNOWN to them, not dark. Read-only.
   * @param {number} x @param {number} y @param {number} z @returns {boolean}
   */
  isLit(x, y, z) {
    if (y >= MAX_Y || y < this.minY) return true; // getLight answers these two without any job
    const col = this.column(x >> 4, z >> 4);
    if (!col || !col.ready) return false;
    const sy = y >> 4;
    return !!col.light[sy - SY_MIN] || this.settledSection(col, sy);
  }

  /**
   * Command. Changes a block, records the edit for saving and schedules re-meshing.
   * @param {number} x @param {number} y @param {number} z
   * @param {number} id - new block id
   * @param {boolean} [record] - false for generation-time changes that need no saving
   * @returns {number} the previous id, or -1 if the cell is not loaded (or outside the world)
   */
  setBlock(x, y, z, id, record = true) {
    if (y < this.minY || y >= MAX_Y) return -1;
    const cx = x >> 4, cz = z >> 4;
    const col = this.column(cx, cz);
    if (!col || !col.hasY(y)) return -1;
    const lx = x & 15, lz = z & 15, c = lz * CS + lx;
    const old = col.get(lx, y, lz);
    if (old === id) return old;
    col.set(lx, y, lz, id);
    // sky light falls straight down: when this cell was or becomes the top blocker of its (x, z), everything down to the lower of the two tops changes
    let skyLow = y;
    if (LIGHT_BLOCK[old] !== LIGHT_BLOCK[id]) {
      const before = Math.min(col.opaqueTop[c], col.skyTop[c]);
      col.updateSkyAt(lx, y, lz);
      skyLow = Math.min(y, before, col.opaqueTop[c], col.skyTop[c]);
    }
    if (record) {
      const key = columnKey(cx, cz);
      if (!this.edits.has(key)) this.edits.set(key, new Map());
      this.edits.get(key).set(colIndex(lx, y, lz), id);
      this.onEdit?.(x, y, z, id, old); // online play (net/): the change goes to the other players
    }
    const lightChange = LIGHT_RGB[old] !== LIGHT_RGB[id] || OPAQUE[old] !== OPAQUE[id];
    this.markAround(x, y, z, lightChange ? LIGHT_REMESH_REACH : EDIT_REMESH_REACH, skyLow, true);
    // A change a painter makes (record false) can set off changes of its own inside the listeners (the multiblock manager removes the other parts of an object whose part was painted over, with record true):
    // those are the painter's doing, not a force's, so listeners are told record = false for them (the edit itself is still recorded as before).
    if (!record) this.painting++;
    try { for (const fn of this.listeners.block) fn(x, y, z, old, id, record && this.painting === 0); } finally { if (!record) this.painting--; }
    return old;
  }

  /**
   * Command. Flags for re-meshing the sections a change at (x, y, z) can reach: `reach` blocks around it (into the neighbouring columns where
   * it is near their side), and down to `skyLow` (sky light falls straight down).
   */
  markAround(x, y, z, reach, skyLow, urgent) {
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    const syLo = sectionOf(Math.max(this.minY, Math.min(skyLow, y - reach))), syHi = sectionOf(y + reach);
    this.markDirty(cx, cz, urgent, syLo, syHi);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nearX = dx === 0 || (dx < 0 ? lx < reach : lx > CS - 1 - reach);
      const nearZ = dz === 0 || (dz < 0 ? lz < reach : lz > CS - 1 - reach);
      if (nearX && nearZ) this.markDirty(cx + dx, cz + dz, urgent, syLo, syHi);
    }
  }

  /**
   * Command. Sets (or with null clears) one owner's light sources that are not blocks (fairy light strings: finds/bulblights.js); they join the
   * block light flood of the mesh jobs. Re-meshes around the cells of the old and the new list (nothing when the list did not change).
   *
   * @param {string} owner
   * @param {number[]|null} list - flat [x, y, z, rgb, ...]: world cells and packed light levels r << 8 | g << 4 | b
   */
  setLamps(owner, list) {
    const old = this.lamps.get(owner) ?? null;
    if (old === list || (old && list && old.length === list.length && old.every((v, k) => v === list[k]))) return;
    if (list?.length) this.lamps.set(owner, list); else this.lamps.delete(owner);
    this.lampSecs.clear();
    for (const l of this.lamps.values()) for (let k = 0; k < l.length; k += 4) this.lampSecs.add(`${l[k] >> 4},${sectionOf(l[k + 1])},${l[k + 2] >> 4}`);
    for (const l of [old, list]) if (l) for (let k = 0; k < l.length; k += 4) this.markAround(l[k], l[k + 1], l[k + 2], LIGHT_REMESH_REACH, l[k + 1], false);
  }

  /**
   * Query. The light sources that are not blocks inside a mesh job's region (the 3 x 3 columns around column (cx, cz), layers y0..y1).
   * @returns {Int32Array} [region index, packed rgb, ...] (light.js computeLight `lamps`)
   */
  lampsIn(cx, cz, y0, y1) {
    const out = [], x0 = (cx - 1) * CS, z0 = (cz - 1) * CS;
    for (const list of this.lamps.values()) for (let k = 0; k < list.length; k += 4) {
      const x = list[k] - x0, y = list[k + 1] - y0, z = list[k + 2] - z0;
      if (x < 0 || z < 0 || y < 0 || x >= RW || z >= RW || y >= y1 - y0) continue;
      out.push((y * RW + z) * RW + x, list[k + 3]);
    }
    return Int32Array.from(out);
  }

  /**
   * Command. Flags sections of a column for re-meshing (all sections up to its top when no range is given); `urgent` puts the
   * column at the front of the queue.
   */
  markDirty(cx, cz, urgent = false, syLo = sectionOf(this.minY), syHi = undefined) {
    const col = this.column(cx, cz);
    if (!col || !col.ready) return;
    const hi = syHi ?? sectionOf(Math.max(0, col.top));
    for (let sy = Math.max(syLo, sectionOf(this.minY)); sy <= hi; sy++) { col.dirty.add(sy); col.vis.delete(sy); } // the blocks may have changed: all faces joined until the next mesh job says otherwise
    if (col.evicted) for (const sy of col.evicted) col.dirty.add(sy); // the layers of these were dropped (evictLayers): the column is meshed again in whole, in one job where it can
    if (urgent) col.urgent = true;
    this.cullVersion++;
  }

  /**
   * Command. Streams columns around a point: requests generation, deep slabs and meshing, drops far columns and slabs, applies results.
   * @param {number} px @param {number} py @param {number} pz - world position of the viewer
   */
  update(px, py, pz) {
    const ccx = Math.floor(px / CS), ccz = Math.floor(pz / CS);
    this.center = {cx: ccx, cz: ccz};
    this.eyeY = py;
    const R = this.viewDistance, foci = this.foci(ccx, ccz, py);
    // unload
    for (const [key, col] of this.columns) {
      if (!nearAnyFocus(col, foci, UNLOAD_MARGIN + 1) && !this.corridorOwes(key)) { // a column the corridor still waits for is kept (setCorridor)
        this.shelve(key, col);
        this.columns.delete(key);
        this.lastLookup = {key: NaN, col: null};
        this.cullVersion++;
        for (const fn of this.listeners.unload) fn(col);
      }
    }
    // every job that can go now in one list, nearest first, so the workers build the land around the eye before the land farther out:
    // generation of ring R + 1 (meshing needs neighbours), deep slabs near the eye's height, and meshes
    const jobs = [];
    for (const f of foci) for (let dz = -f.r - 1; dz <= f.r + 1; dz++) for (let dx = -f.r - 1; dx <= f.r + 1; dx++) {
      const cx = f.cx + dx, cz = f.cz + dz;
      const key = columnKey(cx, cz);
      const col = this.columns.get(key) ?? this.newColumn(cx, cz);
      if (!col.requested) jobs.push({col, tier: f.tier, d: (f.along ?? 0) + jobDistance(col, f.cx, f.cz, 0) - CS - TIE_FIRST}); // one column nearer: the mesh of its inner neighbour waits for it
    }
    if (this.minY < 0) for (const j of this.deepWanted(ccx, ccz, py, R)) jobs.push({...j, d: j.d - CS - TIE_FIRST});
    for (const j of this.corridorJobs()) jobs.push(j);
    for (const j of this.meshJobs(ccx, ccz, py, R)) jobs.push({...j, mesh: true});
    jobs.sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1) || a.d - b.d); // the route ahead of a ride (tier 0) before the ring round the eye, each nearest first
    let held = 0;
    const now = performance.now(), paused = now < this.pausedUntil; // a worker was out of memory a moment ago: results are still applied, nothing new is sent
    this.scout.designAhead([px, pz], this.topSpeed, (R + 1) * CS, this.velocityOf(px, pz, now));
    for (const j of paused ? [] : jobs) {
      if (!this.stillWanted(j)) continue; // the same job came from two places (the ring round the eye and the route ahead): the first one sent it
      if (!j.mesh && !this.scout.designed(columnRect(j.col))) { j.col.heldSince ??= now; held++; continue; } // a column that touches the zone of an Underworld course not designed yet waits for it (era 28; every other column goes on)
      if (!j.mesh && j.col.heldSince !== undefined) { this.stats.designHeldColumns++; this.stats.designHeldMs += now - j.col.heldSince; j.col.heldSince = undefined; }
      if (j.mesh && this.results.length >= this.pool.length) { held++; continue; } // the results not yet applied are as many as the workers: more would only pile up in memory (the main thread applies them slowest)
      const sent = j.mesh ? this.sendMesh(j.col, j.lo, j.hi) : j.k !== undefined ? this.sendDeep(j.col, j.k) : this.sendGen(j.col);
      if (!sent) break;
    }
    mark(PHASE.meshUpload);
    this.applyResults();
    this.packSome();
    mark(PHASE.world);
    if (++this.updates % EVICT_EVERY_UPDATES === 0) this.evictLayers(this.keepRing);
    if (this.updates % ADAPT_EVERY_UPDATES === 0) this.adaptPool();
    this.stats.pending = this.pool.reduce((n, w) => n + w.busy, 0) + this.results.length + held; // in flight, finished but not yet applied, and held back
  }

  /**
   * Command (adds a column). A new column at (cx, cz): empty, or, when its blocks were kept (shelve), ready at once with them, so a place the viewer has left and comes
   * back to (a ride's second round, a walk back) is only meshed again, not generated again. Tells the "gen" and "ready" listeners and the spawn handler, as a generated column does.
   */
  newColumn(cx, cz) {
    const col = new Column(cx, cz), key = columnKey(cx, cz), kept = this.shelf.get(key);
    this.columns.set(key, col);
    if (!kept) return col;
    this.shelf.delete(key); this.shelfBytes -= kept.bytes;
    const {packed, ...state} = kept.state;
    Object.assign(col, state);
    if (packed) col.secs = unpackSecs(packed); // packed: world/pack.js
    col.ready = true; col.requested = true;
    this.stats.shelved++;
    for (const fn of this.listeners.gen) fn(col);
    this.applyEdits(col, this.minY, MAX_Y);
    this.markDirty(cx, cz, false, sectionOf(this.minY));
    for (const fn of this.listeners.ready) fn(col);
    const spawns = [...col.spawns, ...[...col.deepSpawns.values()].flat()];
    if (spawns.length) this.onSpawns(spawns, col);
    return col;
  }

  /**
   * Command. Keeps the blocks of a column that is about to be dropped (its surface band and the deep slabs it has), not its light or geometry, within `shelfBudget()`:
   * the oldest are let go first.
   */
  shelve(key, col) {
    if (!col.ready) return;
    const state = {secs: col.secs, surf: col.surf, biomes: col.biomes, top: col.top, opaqueTop: col.opaqueTop, skyTop: col.skyTop, spawns: col.spawns, deepSpawns: col.deepSpawns,
      deep: col.deep.map(v => v === SLAB.READY ? SLAB.READY : SLAB.NONE)};
    if (this.shelf.has(key)) this.shelfBytes -= this.shelf.get(key).bytes;
    const entry = {state, bytes: shelfBytesOf(state)};
    this.shelf.set(key, entry); this.shelfBytes += entry.bytes; this.unpacked.push(key); // raw for now: packSome packs it within a few updates (packing a column takes about 2 ms)
    const budget = this.shelfBudget();
    for (const [k, e] of this.shelf) { if (this.shelfBytes <= budget) break; if (this.corridor?.byKey.has(k)) continue; this.shelf.delete(k); this.shelfBytes -= e.bytes; } // the corridor's columns stay
  }

  /**
   * Command. Packs the columns of the shelf that are still raw (world/pack.js), for about PACK_MS_PER_UPDATE of an update (at least one): raw they take about 20 times the room.
   */
  packSome() {
    const start = performance.now();
    while (this.unpacked.length) {
      const key = this.unpacked.shift(), e = this.shelf.get(key);
      if (!e || e.state.packed) continue; // let go, or shelved again and already packed
      this.shelfBytes -= e.bytes;
      e.state = {...e.state, packed: packSecs(e.state.secs), secs: undefined};
      e.bytes = shelfBytesOf(e.state); this.shelfBytes += e.bytes;
      if (performance.now() - start >= PACK_MS_PER_UPDATE) break;
    }
  }

  /**
   * Query. Bytes the shelf may hold: what the process's heap has left (TAB_HEAP_MIB) after the page at its worst, the page frozen before it, the other workers and every
   * world worker at its worst, less one more worker's worth: the pool is cut (adaptPool) only after the page has grown, so that room stays free for a pool that is late.
   * Never negative: a machine with no room keeps nothing. The columns of a corridor (setCorridor) are kept besides, and the shelf never lets them go.
   */
  shelfBudget() {
    return Math.max(0, (TAB_HEAP_MIB - PAGE_HEAP_MIB - FROZEN_PAGE_HEAP_MIB - OTHER_WORKERS_HEAP_MIB - (this.pool.length + 1) * WORLD_WORKER_HEAP_MIB) * MIB);
  }

  /**
   * Command. Sets the route a ride will follow (rails/runtime.js), from the viewer on: the land along it is generated, built and kept before the viewer gets there, ahead
   * of everything round the eye (`foci`). An empty list when the viewer is not on a ride.
   * @param {Array<{x: number, y: number, z: number, along: number}>} points - route points (world blocks) with their blocks of route from the viewer
   */
  setAhead(points) { this.ahead = points; this.aheadFoci = aheadFoci(points, AHEAD_REACH); }

  /**
   * Command (keeps the last position it measured from). The viewer's velocity [vx, vz] in blocks per second over the last VELOCITY_WINDOW_S seconds or more, what the Underworld designs are ordered by (planner.js designAhead): null until a window has passed (nothing is designed ahead before the first measure: the cell to start with depends on where the viewer goes).
   *
   * @param {number} x @param {number} z - the viewer @param {number} nowMs - performance.now()
   */
  velocityOf(x, z, nowMs) {
    const from = this.velocityFrom;
    if (!from) this.velocityFrom = {x, z, t: nowMs};
    else if ((nowMs - from.t) / 1000 >= VELOCITY_WINDOW_S) { const dt = (nowMs - from.t) / 1000; this.velocity = [(x - from.x) / dt, (z - from.z) / dt]; this.velocityFrom = {x, z, t: nowMs}; }
    return this.velocity;
  }

  /**
   * Query. Bytes the corridor of a route may hold: what the process's heap (TAB_HEAP_MIB) has left after the page at its worst, the page frozen before it, the other workers and ONE world
   * worker (the pool is cut, adaptPool, to what the heap then holds: a ride that keeps its land is worth a worker or two, and a pool of one can still load). Never negative.
   */
  corridorBudget() { return Math.max(0, TAB_HEAP_MIB - PAGE_HEAP_MIB - FROZEN_PAGE_HEAP_MIB - OTHER_WORKERS_HEAP_MIB - WORLD_WORKER_HEAP_MIB) * MIB; }

  /**
   * Command. Keeps the land along a whole route loaded for as long as the corridor is set (R295: a ride is the same road every time, and a ride that stops to load is a ride that feels awful):
   * every column the route passes (and the ring of generation round it) is generated and its deep slabs loaded in the order of the route, with its blocks KEPT: a column of the corridor is
   * not unloaded before it is done; then it goes on the shelf (packed: a column takes about 6 KiB there, 120 raw) where the budget never takes it, and comes back, ready, as the window ahead of the cart reaches it. Meshes are not kept (evictLayers lets them go; the window ahead of the cart, `setAhead`, builds them again as it comes).
   * The corridor holds at most `corridorBudget()` bytes of packed columns; the last stretch of a route that does not fit is left out (it loads just in time, and the
   * ride slows for it as before) and `corridor.left` says how many columns that is. Setting the same corridor again changes nothing.
   *
   * @param {string} id - what the route is (a coaster's id)
   * @param {Array<{x: number, y: number, z: number, along: number}>} points - the whole route, ROUTE_STEP apart
   */
  setCorridor(id, points) {
    if (this.corridor?.id === id) return;
    const slabsOf = (lo, hi) => this.minY < 0 ? slabsIn(lo, hi, this.minY, DEEP_SLAB) : [];
    const all = corridorOf(points, AHEAD_REACH, slabsOf, DEEP_LOAD_MARGIN), fit = Math.max(0, Math.floor(this.corridorBudget() / COLUMN_PACKED_BYTES)), cols = all.slice(0, fit);
    this.corridor = {id, cols, points, byKey: new Map(cols.map(e => [e.key, e])), cursor: 0, length: points.at(-1)?.along ?? 0, left: all.length - cols.length};
  }

  /** Command. Lets the corridor of a route go (its columns unload when the eye is not near them either). Another corridor stays. */
  clearCorridor(id) { if (this.corridor?.id === id) this.corridor = null; }

  /** Query. Blocks of the route (corridor) from its start to the point of it nearest to a world position, or 0 with no corridor. */
  corridorAlong(x, y, z) {
    let best = 0, bestD = Infinity;
    for (const p of this.corridor?.points ?? []) { const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < bestD) { bestD = d; best = p.along; } }
    return best;
  }

  /** Query. Whether the corridor keeps deep slab k of a column. */
  corridorKeeps(col, k) { return !!this.corridor?.byKey.get(columnKey(col.cx, col.cz))?.slabs.includes(k); }

  /** Query. Whether a column of the corridor has its blocks (generated, every deep slab it needs loaded). */
  corridorColumnDone(e) {
    const col = this.columns.get(e.key), deep = col?.ready ? col.deep : this.shelf.get(e.key)?.state.deep; // loaded, or on the shelf with its blocks
    return !!deep && e.slabs.every(k => deep[k] === SLAB.READY);
  }

  /** Query. Whether the corridor still waits for a column to be done (so it must not be unloaded): it is a column of the corridor and not yet done. */
  corridorOwes(key) { const e = this.corridor?.byKey.get(key); return !!e && !this.corridorColumnDone(e); }

  /**
   * Query. The jobs the corridor still needs, nearest along the route first: as many as the workers can take (JOBS_PER_WORKER each: a worker takes no more, so a longer list would only be sorted and dropped), generation
   * of the columns, then the deep slabs of the ones generated. Creates the columns it asks for, in the order of the route (a column of the corridor is never unloaded, so it exists from then on).
   */
  corridorJobs() {
    const c = this.corridor;
    if (!c) return [];
    const cap = this.pool.length * JOBS_PER_WORKER, jobs = [];
    while (c.cursor < c.cols.length && this.corridorColumnDone(c.cols[c.cursor])) c.cursor++; // the columns before it are done for good (a corridor column is never unloaded)
    for (let i = c.cursor; i < c.cols.length && jobs.length < cap; i++) {
      const e = c.cols[i];
      if (this.corridorColumnDone(e)) continue; // loaded or on the shelf
      const col = this.columns.get(e.key) ?? this.newColumn(e.cx, e.cz);
      if (!col.requested) { jobs.push({col, tier: CORRIDOR_TIER, d: e.along - CS - TIE_FIRST}); continue; }
      if (!col.ready) continue;
      for (const k of e.slabs) if (col.deep[k] === SLAB.NONE) jobs.push({col, k, tier: CORRIDOR_TIER, d: e.along});
    }
    return jobs;
  }

  /**
   * Query. How far the corridor is loaded and whether a cart may leave now: the columns done of those wanted, the work left at the measured job times, and the departure gate (departureGate:
   * the work ends before the cart could reach the end of the route). Null with no corridor.
   *
   * @param {number} speed - top speed of the cart (blocks per second) @param {number} remaining - blocks of route to ride
   * @returns {{done: number, total: number, fraction: number, etaSeconds: number, routeSeconds: number, safe: boolean, left: number} | null}
   */
  corridorStatus(speed, remaining) {
    const c = this.corridor;
    if (!c) return null;
    const m = this.jobMs;
    let done = 0, workMs = 0;
    for (const e of c.cols) {
      if (this.corridorColumnDone(e)) { done++; continue; }
      const col = this.columns.get(e.key);
      workMs += (col?.ready ? 0 : m.gen ?? Infinity) + e.slabs.filter(k => col?.deep[k] !== SLAB.READY).length * (m.deep ?? Infinity);
    }
    return this.corridorLast = {done, total: c.cols.length, fraction: c.cols.length ? done / c.cols.length : 1, left: c.left, ...departureGate({workMs, workers: this.pool.length, remaining, speed, margin: DEPARTURE_MARGIN})}; // kept for the progress line (rails/runtime.js)
  }

  /** Query. Whether a job still has to be sent: a column generates once, a slab loads once, and a mesh job's sections must all still be dirty. */
  stillWanted(j) {
    if (j.mesh) { for (let sy = j.lo; sy <= j.hi; sy++) if (!j.col.dirty.has(sy)) return false; return true; }
    return j.k !== undefined ? j.col.deep[j.k] === SLAB.NONE : !j.col.requested;
  }

  /**
   * Query. How far ahead the route must be loaded for a viewer going `speed` blocks per second that may speed up by `climb`, from the job times the
   * workers have shown (lookAhead). `null` until a job of every kind has finished: nothing is measured then.
   * @returns {{seconds: number, blocks: number, sustained: boolean, maxSpeed: number} | null}
   */
  lookAheadFor(speed, climb) {
    const m = this.jobMs, workers = this.pool.length;
    if (m.gen === undefined || m.deep === undefined || m.mesh === undefined) return null;
    const slabs = slabsIn(-AHEAD_REACH - DEEP_LOAD_MARGIN, AHEAD_REACH + DEEP_LOAD_MARGIN, this.minY, DEEP_SLAB).length;
    const columnMs = slabs * m.deep + m.mesh, edge = 2 * AHEAD_GEN_RING + 1, inner = 2 * AHEAD_MESH_RING + 1;
    const busyMs = this.pool.reduce((n, w) => { for (const job of w.jobs.values()) n += m[job.type] ?? 0; return n; }, 0);
    return lookAhead({speed, climb, workers, stepMs: edge * m.gen + inner * columnMs, footMs: edge * edge * m.gen + inner * inner * columnMs, busyMs});
  }

  /**
   * Query. Blocks of route from the viewer to the first route point whose place is not shown yet (shownAt), or Infinity when all are.
   * @param {Array<{x: number, y: number, z: number, along: number}>} points
   */
  routeReadyUntil(points) {
    for (const p of points) if (!this.shownAt(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) return p.along;
    return Infinity;
  }

  /**
   * Command. Keeps a place loaded and meshed besides the eye's: the columns within `r` of the column of (x, z), as if the eye were there (generation, meshes, deep slabs; a pin is never drawn
   * by itself, only seen through a portal or from the eye when it comes near). Replaces the pin of the same key.
   * @param {string} key @param {number} x @param {number} y @param {number} z - world position @param {number} r - columns
   */
  pin(key, x, y, z, r) {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), old = this.pins.get(key);
    if (old && old.cx === cx && old.cz === cz && old.r === r && old.y === y) return;
    this.pins.set(key, {cx, cz, y, r});
  }

  /** Command. Lets a pinned place go (its columns unload when the eye is not near them either). */
  unpin(key) { this.pins.delete(key); }

  /** Query. The places the world keeps loaded: the eye's, then the pins, then the route ahead of a ride (`tier` 0: its jobs go first, `along`: blocks of route from the viewer; setAhead). */
  foci(ccx, ccz, py, R = this.viewDistance) { return [{cx: ccx, cz: ccz, y: py, r: R, eye: true}, ...this.pins.values(), ...this.aheadFoci]; }

  /**
   * Command (drops far deep slabs). The deep slabs to load around the eye, with their distance from the eye in blocks, and the slabs to forget.
   * @returns {Array<{col: Column, k: number, d: number}>}
   */
  deepWanted(ccx, ccz, py, R) {
    const foci = this.foci(ccx, ccz, py, R), V = this.verticalView();
    const out = []; let drops = DEEP_DROPS_PER_UPDATE;
    for (const col of this.columns.values()) {
      if (!col.ready) continue;
      for (let k = 0; k < DEEP_SLABS && drops > 0; k++) {
        if (col.deep[k] !== SLAB.READY) continue;
        const lo = this.minY + k * DEEP_SLAB, hi = lo + DEEP_SLAB - 1;
        if (!foci.some(f => this.keepsSlab(f, col, lo, hi, V)) && !this.corridorKeeps(col, k)) { this.dropSlab(col, k); drops--; }
      }
      const f = bestFocus(col, foci, 1);
      if (!f) continue;
      const fV = f.V ?? V, load = slabsIn(f.y - fV - DEEP_LOAD_MARGIN, f.y + fV + DEEP_LOAD_MARGIN, this.minY, DEEP_SLAB);
      // a slab the meshes in view need ranks like its column; one only in the load margin past the view goes after every column in view
      for (const k of load) if (col.deep[k] === SLAB.NONE) {
        const lo = this.minY + k * DEEP_SLAB, needed = lo + DEEP_SLAB > f.y - fV - CS && lo < f.y + fV + CS;
        out.push({col, k, tier: f.tier, d: (f.along ?? 0) + jobDistance(col, f.cx, f.cz, 0) + (needed ? 0 : (R + 2) * CS)});
      }
    }
    return out;
  }

  /** Query. Whether a place of the world (the eye's: any column; a pin or a route point: the columns near it) keeps a deep slab, world y lo..hi: the slab is inside the loaded range of the place with the unload margin. */
  keepsSlab(f, col, lo, hi, V) {
    const fV = f.V ?? V, keepLo = f.y - fV - DEEP_LOAD_MARGIN - DEEP_UNLOAD_MARGIN, keepHi = f.y + fV + DEEP_LOAD_MARGIN + DEEP_UNLOAD_MARGIN;
    return hi >= keepLo && lo <= keepHi && (f.eye || Math.max(Math.abs(col.cx - f.cx), Math.abs(col.cz - f.cz)) <= f.r + 1);
  }

  /** Command. Forgets a deep slab of a column (blocks, light, geometry); it is generated again, with its edits, when the eye comes back. */
  dropSlab(col, k) {
    const lo = sectionOf(this.minY + k * DEEP_SLAB), hi = lo + DEEP_SLAB / CS - 1;
    const hadMesh = [...col.meshSecs.keys(), ...(col.evicted ?? [])].some(sy => sy >= lo && sy <= hi);
    col.dropSections(lo, hi);
    col.deep[k] = SLAB.NONE; col.deepSpawns.delete(k);
    this.cullVersion++;
    if (hadMesh) this.emitMesh(col, 0);
  }

  /** Query. Whether the 3 x 3 columns around `col` have their blocks for world y lo..hi (inclusive). */
  loadedAround(col, lo, hi) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = this.column(col.cx + dx, col.cz + dz);
      if (!n || !n.ready) return false;
      if (lo < 0) for (const k of slabsIn(lo, Math.min(hi, -1), this.minY, DEEP_SLAB)) if (n.deep[k] !== SLAB.READY) return false;
    }
    return true;
  }

  /**
   * Query. Whether a section can have no geometry: it and its six neighbour sections are all air, or all of them are
   * filled with one opaque block (buried rock). Such sections are settled without a mesh job, unless a lamp is in a section next to it
   * (setLamps): then a mesh job keeps its light, so a creature in the air under a string of lights is lit by it.
   */
  settledSection(col, sy) {
    const s = col.secs[sy - SY_MIN];
    const kind = sec => !sec ? 0 : (sec[0] !== 0 && OPAQUE[sec[0]] && sec === uniformSection(sec[0])) ? 1 : 2;
    const k = kind(s);
    if (k === 2) return false;
    if (kind(col.secs[sy + 1 - SY_MIN]) !== k || (sy - 1 >= sectionOf(this.minY) && kind(col.secs[sy - 1 - SY_MIN]) !== k)) return false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.column(col.cx + dx, col.cz + dz);
      if (!n || kind(n.secs[sy - SY_MIN]) !== k) return false;
    }
    if (this.lampSecs.size) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      if (this.lampSecs.has(`${col.cx + dx},${sy + dy},${col.cz + dz}`)) return false;
    return true;
  }

  /**
   * Command (settles sections that need no mesh). The mesh jobs that can go now for dirty sections of columns in view: surface
   * sections always, deep sections inside the vertical view; a job waits until the 3 x 3 columns have the blocks of its sections and
   * their margins. Each job has its distance from the eye in blocks (an urgent one, after an edit, -Infinity).
   * @returns {Array<{col: Column, lo: number, hi: number, d: number}>}
   */
  meshJobs(ccx, ccz, py, R) {
    const foci = this.foci(ccx, ccz, py, R), V = this.verticalView(), jobs = [];
    for (const col of this.columns.values()) {
      if (!col.ready) continue;
      if (!col.dirty.size) { if (!col.jobOf.size) col.meshed = true; continue; } // nothing to mesh and nothing on its way: a column of empty air (the void round a station) has no geometry to wait for
      const f = bestFocus(col, foci, 0);
      if (!f) continue;
      if (!this.neighboursReady(col)) continue;
      const fV = f.V ?? V, vLo = f.y - fV, vHi = f.y + fV;
      const list = [], wanted = slabsIn(vLo - DEEP_LOAD_MARGIN, vHi + DEEP_LOAD_MARGIN, this.minY, DEEP_SLAB);
      let settled = false, waiting = false;
      for (const sy of [...col.dirty].sort((a, b) => a - b)) {
        const lo = sy * CS, hi = lo + CS - 1;
        if (lo < 0 && (hi < vLo || lo > vHi) && !col.evicted?.has(sy)) continue; // deep and out of view: stays dirty until the eye comes near (unless it is shown and only its layers were dropped: the column waits for it)
        // a column waits for the blocks around it that are on their way (deep slabs near the eye's height, see deepWanted), so it is meshed
        // in whole runs, not piece by piece as slabs arrive. Blocks that are not wanted (far above or below) never come: those sections are skipped.
        if (!this.loadedAround(col, lo - CS, hi + CS)) {
          if (slabsIn(lo - CS, Math.min(hi + CS, -1), this.minY, DEEP_SLAB).some(k => wanted.includes(k))) { waiting = true; break; } // a slab the meshing needs is on its way (the slabs deepWanted loads: the same range, so a wait always ends)
          if (col.evicted?.delete(sy)) settled = true; // its blocks are gone: it leaves the display
          continue;
        }
        if (this.settledSection(col, sy)) { col.dirty.delete(sy); if (col.meshSecs.delete(sy) | col.evicted?.delete(sy)) settled = true; col.light[sy - SY_MIN] = undefined; continue; }
        list.push(sy);
      }
      if (settled) this.emitMesh(col, 0);
      if (waiting) continue;
      if (!list.length && !col.dirty.size && !col.jobOf.size) col.meshed = true; // every section settled as empty air
      for (const [lo, hi] of sectionRuns(list, MESH_RUN)) {
        const mid = (lo + hi + 1) * CS / 2;
        jobs.push({col, lo, hi, tier: f.tier, d: col.urgent ? -Infinity : (f.along ?? 0) + jobDistance(col, f.cx, f.cz, mid - f.y)}); // a section far above or below the eye (the surface seen from the deep) waits
      }
    }
    return jobs;
  }

  /** Query. Whether all eight neighbours of a column have their surface band. */
  neighboursReady(col) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = this.column(col.cx + dx, col.cz + dz);
      if (!n || !n.ready) return false;
    }
    return true;
  }

  /** Command. Notes a job a worker now holds (the watchdog and the requeue need to know what it was). @param {object} job - {type, cx, cz, ...} */
  sendJob(w, id, job) { w.busy++; w.jobs.set(id, {...job, t0: performance.now(), bytes: job.bytes ?? 0}); }

  /** Command. Picks the least busy worker with room; returns it or null. */
  freeWorker() {
    let best = null;
    for (const w of this.pool) if (w.busy < JOBS_PER_WORKER && (!best || w.busy < best.busy)) best = w;
    return best;
  }

  /** Command. Sends a generation job for the surface band; false when no worker has room. */
  sendGen(col) {
    const w = this.freeWorker();
    if (!w) return false;
    col.requested = true;
    const id = this.nextId++;
    this.sendJob(w, id, {type: "gen", cx: col.cx, cz: col.cz});
    this.stats.genJobs++;
    w.worker.postMessage({type: "gen", id, cx: col.cx, cz: col.cz, seed: this.seed, era: this.era, extras: this.extras, designs: this.scout.designTable()}); // designs: the Underworld courses designed so far (era 28), which the worker replays
    return true;
  }

  /** Command. Sends a generation job for deep slab k of a column; false when no worker has room. */
  sendDeep(col, k) {
    const w = this.freeWorker();
    if (!w) return false;
    col.deep[k] = SLAB.ASKED;
    const id = this.nextId++;
    this.sendJob(w, id, {type: "deep", cx: col.cx, cz: col.cz, k});
    this.stats.deepJobs++;
    const y0 = this.minY + k * DEEP_SLAB;
    w.worker.postMessage({type: "deep", id, cx: col.cx, cz: col.cz, seed: this.seed, era: this.era, y0, y1: y0 + DEEP_SLAB, extras: this.extras, designs: this.scout.designTable()}); // designs: see sendGen; extras: a forced test facility reaches into the deep band (vast/annex)
    return true;
  }

  /** Command. Sends a mesh job for sections lo..hi of a column with copies of the nine columns' blocks; false when no worker has room. */
  sendMesh(col, lo, hi) {
    const w = this.freeWorker();
    if (!w) return false;
    const id = this.nextId++, y0 = (lo - 1) * CS, y1 = (hi + 2) * CS;
    for (let sy = lo; sy <= hi; sy++) { col.dirty.delete(sy); col.jobOf.set(sy, id); }
    col.urgent = false;
    this.stats.meshJobs++;
    const cols = [], skyIn = new Uint8Array(RW * RW), fill = ID[UNLOADED_FILL];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const n = this.column(col.cx + dx, col.cz + dz);
      cols.push(this.flatOf(n, y0, y1, fill));
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) skyIn[((dz + 1) * CS + z) * RW + (dx + 1) * CS + x] = n.skyAbove(x, y1 - 1, z);
    }
    const lamps = this.lampsIn(col.cx, col.cz, y0, y1);
    this.sendJob(w, id, {type: "mesh", cx: col.cx, cz: col.cz, lo, hi, bytes: arraysBytes(cols) + skyIn.byteLength + lamps.byteLength});
    w.worker.postMessage({type: "mesh", id, cx: col.cx, cz: col.cz, cols, y0, h: y1 - y0, syLo: lo, syHi: hi, floorY: this.minY, seed: this.seed, era: this.era, skyIn, lamps}, [...cols.map(c => c.buffer), skyIn.buffer, lamps.buffer]);
    return true;
  }

  /** Query. A flat copy of a column's blocks y0 <= y < y1; unloaded deep cells and cells under the world floor read as `fill` / bedrock. */
  flatOf(col, y0, y1, fill) {
    const out = col.flat(y0, y1), layer = CS * CS;
    for (let y = y0; y < Math.min(0, y1); y += CS) {
      if (y < this.minY) out.fill(ID.bedrock, (y - y0) * layer, (y - y0 + CS) * layer);
      else if (!col.hasY(y)) out.fill(fill, (y - y0) * layer, (y - y0 + CS) * layer);
    }
    return out;
  }

  /** Command. Handles finished jobs (generation at once, mesh results while the frame's MESH_APPLY_MS budget lasts, one at least). */
  applyResults() {
    const t0 = performance.now(), rest = [];
    let meshes = 0;
    for (const r of this.results) {
      if (r.type === "gen") this.finishGen(r);
      else if (r.type === "deep") this.finishDeep(r);
      else if (meshes === 0 || performance.now() - t0 < MESH_APPLY_MS) { this.finishMesh(r); meshes++; } else rest.push(r);
    }
    this.results = rest;
  }

  /** Command. Stores the generated surface band, applies its saved edits, hands creature spawns on. */
  finishGen(r) {
    const col = this.column(r.cx, r.cz);
    if (!col) return;
    col.putSections(r.secs); col.surf = r.surf; col.biomes = r.biomes; col.spawns = r.spawns;
    for (const fn of this.listeners.gen) fn(col);
    this.applyEdits(col, 0, MAX_Y);
    col.ready = true;
    col.computeSkyTops();
    this.markDirty(col.cx, col.cz, false, 0);
    for (const fn of this.listeners.ready) fn(col);
    if (r.spawns.length) this.onSpawns(r.spawns, col);
  }

  /** Command. Stores a generated deep slab and its saved edits, fixes the sky tops that stopped at it, re-meshes around it. */
  finishDeep(r) {
    const col = this.column(r.cx, r.cz);
    const k = Math.floor((r.y0 - this.minY) / DEEP_SLAB);
    if (!col || col.deep[k] !== SLAB.ASKED) return; // the column or the slab was dropped while the job ran
    col.putSections(r.secs);
    col.deep[k] = SLAB.READY; col.deepSpawns.set(k, r.spawns);
    this.applyEdits(col, r.y0, r.y1);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const c = z * CS + x;
      if (col.opaqueTop[c] >= r.y0 && col.opaqueTop[c] < r.y1) col.scanSky(x, z, Math.max(col.opaqueTop[c], col.skyTop[c]));
    }
    const lo = sectionOf(r.y0) - 1, hi = sectionOf(r.y1 - 1) + 1;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.markDirty(col.cx + dx, col.cz + dz, false, lo, hi);
    for (const fn of this.listeners.deep) fn(col, r.y0, r.y1);
    if (r.spawns.length) this.onSpawns(r.spawns, col);
  }

  /** Command. Writes the saved edits of a column that fall in y0 <= y < y1 into its blocks. */
  applyEdits(col, y0, y1) {
    const edits = this.edits.get(columnKey(col.cx, col.cz));
    if (!edits) return;
    const lo = y0 * CS * CS, hi = Math.min(y1, MAX_Y) * CS * CS;
    for (const [i, id] of edits) if (i >= lo && i < hi) col.set(i & 15, i >> 8, (i >> 4) & 15, id);
  }

  /** Command. Stores light and geometry of a mesh job (sections a newer job is already redoing are skipped) and tells the renderer. */
  finishMesh(r) {
    const col = this.column(r.cx, r.cz);
    if (!col) return;
    const got = new Map(r.sections.map(s => [s.sy, s]));
    const area = CS * CS * CS;
    for (let sy = r.syLo; sy <= r.syHi; sy++) {
      if (col.jobOf.get(sy) !== r.id) continue;
      col.jobOf.delete(sy);
      const s = got.get(sy);
      if (s) col.meshSecs.set(sy, {op: s.op, bl: s.bl}); else col.meshSecs.delete(sy);
      col.evicted?.delete(sy); // this section's layers are here again
      if (!col.dirty.has(sy)) col.vis.set(sy, r.vis[sy - r.syLo]); // a section changed since the job was sent keeps "all joined" until its next job
      col.light[sy - SY_MIN] = r.light.slice((sy - r.syLo) * area, (sy - r.syLo + 1) * area);
      col.sites.set(sy, sitesIn(r.sites, sy * CS, sy * CS + CS));
    }
    col.meshed = true;
    this.emitMesh(col, r.id);
    if (!col.evicted && this.ringOf(col) > this.keepRing) this.evictLayers(this.keepRing, col);
  }

  /** Query. How many columns (in x or z, the larger) a column is from the eye's. */
  ringOf(col) { return Math.max(Math.abs(col.cx - this.center.cx), Math.abs(col.cz - this.center.cz)); }

  /**
   * Command. Drops the mesh layers kept for a re-merge (`meshSecs`) of every column more than `keepRing` columns from the eye (or of one column).
   * The geometry the renderer has stays as it is. The sections that had layers are remembered in `col.evicted`; the next change to the column
   * marks all of them dirty (markDirty), and the geometry is replaced only once they are all meshed again (emitMesh).
   * @param {number} keepRing - columns around the eye that keep their layers (0: only the eye's own column)
   * @param {Column} [only] - just this column
   * @returns {number} bytes given back
   */
  evictLayers(keepRing, only = null) {
    let freed = 0;
    for (const col of only ? [only] : this.columns.values()) {
      if (!col.meshSecs.size || this.ringOf(col) <= keepRing) continue;
      freed += arraysBytes(layerArrays(col.meshSecs.values()));
      col.evicted ??= new Set();
      for (const sy of col.meshSecs.keys()) col.evicted.add(sy);
      col.meshSecs.clear();
    }
    return freed;
  }

  /** Command. Asks again for the sections of an evicted column that are not on their way (their layers are needed to build the geometry anew). */
  restoreLayers(col) {
    for (const sy of col.evicted) if (!col.jobOf.has(sy)) col.dirty.add(sy);
    col.urgent = false;
  }

  /** Command. Tells the "mesh" listeners (renderer, effects) the column's current geometry: every meshed section and every site. */
  emitMesh(col, id) {
    if (col.evicted?.size) { this.restoreLayers(col); return; } // some layers were dropped: the geometry stays as it is until they are meshed again
    col.evicted = null;
    const sections = [...col.meshSecs].sort((a, b) => a[0] - b[0]).map(([sy, m]) => ({sy, op: m.op, bl: m.bl}));
    const parts = [...col.sites.values()], sites = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { sites.set(p, at); at += p.length; }
    this.cullVersion++;
    for (const fn of this.listeners.mesh) fn(col, {id, sections, sites});
  }

  /**
   * Query. Face joins of a section for the cave culling (cull.js): from its last mesh job; for sections no job looked at, from what
   * they hold (air or a see-through block everywhere: all joined; one opaque block everywhere: none); all joined where nothing is
   * known (a column or deep slab not loaded, a section waiting for its job).
   */
  sectionJoins(cx, sy, cz) {
    const col = this.column(cx, cz);
    if (!col || !col.ready || !col.hasY(sy * CS)) return ALL_JOINED;
    const s = col.secs[sy - SY_MIN];
    if (!s) return ALL_JOINED;
    if (isShared(s)) return OPAQUE[s[0]] ? 0 : ALL_JOINED;
    return col.vis.get(sy) ?? ALL_JOINED;
  }

  /**
   * Query. The box of sections the cave culling walks for an eye in column (cx, cz) at height eyeY: the columns that get meshes (view
   * distance); from the lowest section that can have a mesh (the surface band always, the deep band within the vertical view, as the
   * mesh jobs go) up to one layer of air over the highest block of those columns; and no farther above or below the eye than `reach`
   * (the camera's far plane: nothing past it is drawn).
   * @param {number} cx @param {number} cz @param {number} eyeY @param {number} reach - blocks
   * @returns {{x0: number, z0: number, y0: number, w: number, d: number, h: number}}
   */
  cullBox(cx, cz, eyeY, reach) {
    const R = this.viewDistance;
    let top = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const col = this.column(cx + dx, cz + dz);
      if (col?.ready) top = Math.max(top, sectionOf(Math.max(0, col.top)));
    }
    const lowest = Math.max(sectionOf(this.minY), Math.min(0, sectionOf(eyeY - this.verticalView()) - 1));
    const y0 = Math.max(lowest, sectionOf(eyeY - reach)), y1 = Math.max(y0, Math.min(top + 1, sectionOf(eyeY + reach)));
    return {x0: cx - R, z0: cz - R, y0, w: 2 * R + 1, d: 2 * R + 1, h: y1 - y0 + 1};
  }

  /**
   * Query. Whether the place around a world position is ready to stand in: the 3 x 3 columns have their blocks from a section
   * below to a section above it, and the eye's column has no pending or waiting mesh job there.
   */
  readyAt(x, y, z) {
    const col = this.column(x >> 4, z >> 4);
    if (!col || !col.meshed || !this.loadedAround(col, y - CS, y + CS)) return false;
    for (let sy = sectionOf(y) - 1; sy <= sectionOf(y) + 1; sy++) if (col.dirty.has(sy) || col.jobOf.has(sy)) return false;
    return true;
  }

  /**
   * Query. Whether the place around a world position is shown whole: like readyAt, but a section that has been meshed once and is only meshed
   * again (a neighbour's slab arrived, a lamp changed) counts as shown, its old geometry stays up until the new one replaces it. What a ride must not
   * reach before it is true: nothing there but void.
   */
  shownAt(x, y, z) {
    const col = this.column(x >> 4, z >> 4);
    if (!col || !col.meshed || !this.loadedAround(col, y - CS, y + CS)) return false;
    for (let sy = sectionOf(y) - 1; sy <= sectionOf(y) + 1; sy++) if ((col.dirty.has(sy) || col.jobOf.has(sy)) && !col.meshSecs.has(sy) && !col.evicted?.has(sy)) return false;
    return true;
  }

  /** Query. Highest y with a non-air block in a world column of already loaded data, or -1. */
  topY(x, z) {
    const col = this.column(x >> 4, z >> 4);
    if (!col || !col.ready) return -1;
    for (let y = col.top; y >= this.minY && col.hasY(y); y--) if (col.get(x & 15, y, z & 15) !== 0) return y;
    return -1;
  }


  /** Query. How many columns are generated and meshed (for the loading screen and the debug line). */
  progress() {
    let ready = 0, meshed = 0, within = 0;
    const R = this.viewDistance;
    for (const col of this.columns.values()) {
      if (Math.max(Math.abs(col.cx - this.center.cx), Math.abs(col.cz - this.center.cz)) > R) continue;
      within++; if (col.ready) ready++; if (col.meshed) meshed++;
    }
    return {ready, meshed, within};
  }

  /**
   * Query. Casts a ray through the blocks (voxel walk, then exact test against each block's boxes).
   *
   * @param {number[]} origin - [x, y, z]
   * @param {number[]} dir - unit direction [x, y, z]
   * @param {number} range - blocks
   * @param {boolean} [liquids] - whether liquids are hit (pails)
   * @returns {{x:number,y:number,z:number,id:number,nx:number,ny:number,nz:number,fy:number,t:number}|null} the hit block, face normal and distance
   */
  raycast(origin, dir, range, liquids = false) {
    let x = Math.floor(origin[0]), y = Math.floor(origin[1]), z = Math.floor(origin[2]);
    const step = dir.map(d => d > 0 ? 1 : d < 0 ? -1 : 0);
    const tDelta = dir.map(d => d === 0 ? Infinity : Math.abs(1 / d));
    const frac = (o, s) => s > 0 ? 1 - (o - Math.floor(o)) : (o - Math.floor(o));
    let tMax = origin.map((o, i) => dir[i] === 0 ? Infinity : frac(o, step[i]) * tDelta[i]);
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let n = 0; n < 512 && t <= range; n++) {
      const id = y < this.minY ? 0 : this.getBlock(x, y, z); // under the world floor there is nothing to hit (getBlock says bedrock there, for the physics: a ray from the void would hit rock under itself)
      if (id > 0) {
        const d = blocks[id];
        if (d.liquid === null || liquids || d.pickable) {
          const hit = this.testBoxes(origin, dir, x, y, z, id, d.liquid !== null);
          if (hit !== null && hit <= range) {
            const hy = origin[1] + dir[1] * hit - y;
            return {x, y, z, id, nx, ny, nz, fy: Math.min(1, Math.max(0, hy)), t: hit};
          }
        }
      }
      if (tMax[0] < tMax[1] && tMax[0] < tMax[2]) { x += step[0]; t = tMax[0]; tMax[0] += tDelta[0]; nx = -step[0]; ny = 0; nz = 0; }
      else if (tMax[1] < tMax[2]) { y += step[1]; t = tMax[1]; tMax[1] += tDelta[1]; nx = 0; ny = -step[1]; nz = 0; }
      else { z += step[2]; t = tMax[2]; tMax[2] += tDelta[2]; nx = 0; ny = 0; nz = -step[2]; }
    }
    return null;
  }

  /**
   * Query. Distance along a ray to the first block that stops a body (it has a collision box). Plants, flowers, reeds, vines and the like have none: they
   * are in the line of sight of the crosshair but hide nothing, so a boat or a sled behind a tuft of grass can still be reached.
   *
   * @param {number[]} origin - [x, y, z]
   * @param {number[]} dir - unit direction [x, y, z]
   * @param {number} range - blocks
   * @returns {number} the distance, or Infinity when nothing solid lies within range
   */
  firstSolidT(origin, dir, range) {
    for (let from = 0; from < range;) {
      const hit = this.raycast([origin[0] + dir[0] * from, origin[1] + dir[1] * from, origin[2] + dir[2] * from], dir, range - from);
      if (!hit) return Infinity;
      if (collisionBoxes(hit.id)) return from + hit.t;
      from += hit.t + PASS_EPSILON;
    }
    return Infinity;
  }

  /** Query. Distance along the ray to the nearest box of a block (slab-test), or null. */
  testBoxes(origin, dir, bx, by, bz, id, fullBox) {
    const d = blocks[id];
    const list = fullBox && !d.shaped ? [[0, 0, 0, 16, 16, 16]] : d.dyn ? shapeBoxesIn(d, this, bx, by, bz).visual : (d.boxes ?? collisionBoxes(id) ?? [[0, 0, 0, 16, 16, 16]]);
    let best = null;
    for (const b of list) {
      const lo = [bx + b[0] / 16, by + b[1] / 16, bz + b[2] / 16], hi = [bx + b[3] / 16, by + b[4] / 16, bz + b[5] / 16];
      let tmin = 0, tmax = Infinity;
      for (let a = 0; a < 3; a++) {
        if (dir[a] === 0) { if (origin[a] < lo[a] || origin[a] > hi[a]) { tmax = -1; break; } continue; }
        let t1 = (lo[a] - origin[a]) / dir[a], t2 = (hi[a] - origin[a]) / dir[a];
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) break;
      }
      if (tmin <= tmax && tmax >= 0 && (best === null || tmin < best)) best = tmin;
    }
    return best;
  }

  /** Command. Stops the workers (frees threads when leaving a world). */
  dispose() { this.scout.stop(); for (const w of this.pool) { w.unwatch(); w.worker.terminate(); } }

  /**
   * Command. Drops everything the stopped world holds on this thread: its columns (block, light and mesh arrays, effect sites), the answers not applied yetand the light lamps. Not the terrain: the systems made per world that stay after a stop (atlas, deep biomes, sim, drops, mobs) point at it and at this world until the next world starts, about 10 MiB of terrain caches (agents/reports/pageheap295.md). Call after
   * `dispose` and after every system that reads the world has stopped. Why: a system that keeps `world` to notice the next world (deep/biomes/cold.js) kept the whole stopped world alive,
   * and in a page the browser keeps in its back/forward cache that was 34 MiB of arrays and the columns' objects for as long as the tab lives (agents/reports/pageheap295.md).
   * Anything that still uses the world afterwards finds no columns, not stale ones.
   */
  release() { this.columns.clear(); this.results.length = 0; this.lastLookup = {key: NaN, col: null}; this.lamps.clear(); this.lampSecs.clear(); }
}

/**
 * Pure function. Bytes a kept column takes: its packed blocks (or its raw sections that are not shared) and its height maps.
 * @example shelfBytesOf({packed: new Uint8Array(100), opaqueTop: new Int32Array(256), skyTop: new Int32Array(256)}) // 100 + 1024 + 1024
 */
export const shelfBytesOf = state => (state.packed?.byteLength ?? arraysBytes((state.secs ?? []).filter(sec => sec && !isShared(sec)))) + [state.opaqueTop, state.skyTop, state.surf, state.biomes].reduce((n, a) => n + (a?.byteLength ?? 0), 0);

/**
 * Pure function. The first place (the eye's or a pin: {cx, cz, r}) a column lies within, with `slack` columns to spare, or null.
 * @example nearestFocus({cx: 5, cz: 0}, [{cx: 0, cz: 0, r: 6}, {cx: 5, cz: 1, r: 1}], 0) // {cx: 0, cz: 0, r: 6}
 * @example nearestFocus({cx: 9, cz: 0}, [{cx: 0, cz: 0, r: 6}], 0) // null
 */
export const nearestFocus = (col, foci, slack) => foci.find(f => Math.max(Math.abs(col.cx - f.cx), Math.abs(col.cz - f.cz)) <= f.r + slack) ?? null;
/**
 * Pure function. The place of `foci` that ranks first for a column among those it lies within (with `slack` columns to spare): the route ahead of a ride (tier 0) before the others,
 * then the nearest along the route; the eye and the pins keep their order.
 * @example bestFocus({cx: 1, cz: 0}, [{cx: 0, cz: 0, r: 6}, {cx: 1, cz: 0, r: 1, tier: 0, along: 9}], 0) // {cx: 1, cz: 0, r: 1, tier: 0, along: 9}
 * @example bestFocus({cx: 9, cz: 0}, [{cx: 0, cz: 0, r: 6}], 0) // null
 */
export const bestFocus = (col, foci, slack) => {
  let best = null;
  for (const f of foci) {
    if (Math.max(Math.abs(col.cx - f.cx), Math.abs(col.cz - f.cz)) > f.r + slack) continue;
    if (!best || (f.tier ?? 1) < (best.tier ?? 1) || ((f.tier ?? 1) === (best.tier ?? 1) && (f.along ?? 0) < (best.along ?? 0))) best = f;
  }
  return best;
};
/**
 * Pure function. The world rectangle [x0, z0, x1, z1] of a column.
 * @example columnRect({cx: -1, cz: 2}) // [-16, 32, -1, 47]
 */
export const columnRect = ({cx, cz}) => [cx * CS, cz * CS, cx * CS + CS - 1, cz * CS + CS - 1];
/** Pure function. Whether a column lies within any place of `foci` with `slack` columns to spare. */
export const nearAnyFocus = (col, foci, slack) => nearestFocus(col, foci, slack) !== null;

/**
 * Pure function. Distance in blocks from the eye's column (cx, cz) to a column, with a height difference dy in blocks: the order in
 * which the workers get jobs.
 * @example jobDistance({cx: 3, cz: 4}, 0, 0, 0) // 80
 * @example jobDistance({cx: 0, cz: 0}, 0, 0, -30) // 30
 */
export const jobDistance = (col, cx, cz, dy) => Math.hypot((col.cx - cx) * CS, (col.cz - cz) * CS, dy);

/**
 * Pure function. The effect sites (SITE_STRIDE numbers each, y at index 2) whose y lies in yLo <= y < yHi.
 * @example Array.from(sitesIn(Float32Array.from([1, 0.5, 3, 0.5, 6,  1, 0.5, 20, 0.5, 6]), 16, 32)) // [1, 0.5, 20, 0.5, 6]
 */
export function sitesIn(sites, yLo, yHi) {
  const out = [];
  for (let i = 0; i < sites.length; i += SITE_STRIDE) if (sites[i + 2] >= yLo && sites[i + 2] < yHi) for (let k = 0; k < SITE_STRIDE; k++) out.push(sites[i + k]);
  return new Float32Array(out);
}
