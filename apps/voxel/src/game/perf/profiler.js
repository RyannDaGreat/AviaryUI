/**
 * The performance profiler behind the debug panel (F3, second press) and the performance report.
 *
 * It costs nothing while closed: `start()` wraps the `update`/`draw` of every game system (and a list of renderer and world steps) with
 * a timer, and `stop()` takes every wrapper off again, so a closed panel runs the game's own functions and no timer, interval or query.
 * While open, each wrapper times its call and subtracts the time of the wrapped calls inside it, so every figure is SELF time and the
 * figures of one frame add up to the frame.
 *
 * Numbers are summed per frame (a frame is one call of `game.frame`), then averaged over a window of about WINDOW_MS and published as
 * a snapshot (`this.snapshot`). The panel shows the snapshot; the report copies it.
 */
import {Ring, worstMean, percentile} from "./stats.js";
import {GpuTimer} from "./gpu.js";
import {blocks} from "../blocks.js";

/** Longest span (ms) between two frames that still counts as a frame: a hidden tab stops the browser's frame callbacks, and the gap when it comes back is not a slow frame. */
const IDLE_GAP_MS = 2000;
/** How often (ms) the window is turned into a snapshot. */
const WINDOW_MS = 1000;
/** Seconds of frames the 1% figure looks at: long enough that a rare spike is still in it, short enough that it describes where the player is now. */
const STATS_SECONDS = 30;
/** Frames the ring holds: STATS_SECONDS at 270 fps, the fastest screens in use. */
const RING_FRAMES = 8192;
/** Slots for systems: a wrapper gets a slot the first time it is made. */
const MAX_PROBES = 512;
/** Deepest nesting of timed calls (a system calling a system calling ...). */
const MAX_DEPTH = 64;
/** How deep (object fields) the search for systems with `update` or `draw` goes below the game. */
const DISCOVER_DEPTH = 2;
/** Game fields never searched further: big data, not systems. They may still be timed themselves. */
const NO_DESCEND = new Set(["world", "renderer", "settings", "inventory", "atlas", "hud", "input", "canvas", "bindings"]);
/** Methods that make a field a system worth timing. */
const SYSTEM_METHODS = ["update", "draw"];
/** How many seconds of frames the "worst frame" keeps the breakdown of, so a spike a few seconds ago is still shown. */
const WORST_FRAME_SECONDS = 10;
/** Radius (blocks) of the cube counted for light-giving blocks. */
const GLOW_RADIUS = 12;
/** Seconds between counts of light-giving blocks (the count visits every block of the cube). */
const GLOW_PERIOD_S = 2;

/**
 * Steps timed in addition to the systems: [path from the game, method, name shown, GPU label or null]. A path or method that does not exist
 * is skipped (the post-processing object is made when the quality asks for it); every second the list is tried again.
 */
export const EXTRA_PROBES = [
  ["", "sound", "sound() calls", null],
  ["", "sendHud", "hud snapshot", null],
  ["", "dynamicLights", "dynamic lights", null],
  ["world", "meshJobs", "world: mesh job scan", null],
  ["world", "deepWanted", "world: deep job scan", null],
  ["world", "applyResults", "world: apply results", null],
  ["world", "evictLayers", "world: evict layers", null],
  ["world", "sendMesh", "world: send mesh job", null],
  ["world", "sendGen", "world: send gen job", null],
  ["world", "sendDeep", "world: send deep job", null],
  ["world", "finishMesh", "world: finish mesh", null],
  ["world", "emitMesh", "world: emit mesh", null],
  ["renderer", "render", "renderer.render", null],
  ["renderer", "setColumnMeshes", "mesh upload", null],
  ["renderer", "updateUniforms", "renderer uniforms", null],
  ["renderer", "drawWithWaterPass", "water pass", null],
  ["renderer.shadows", "update", "shadows", "shadows"],
  ["renderer.cull", "update", "cave cull", null],
  ["renderer.portalViews", "update", "portal views", "portals"],
  ["renderer.clouds", "update", "clouds", null],
  ["renderer.warp", "frame", "warp noise", "warp"],
  ["renderer.post", "begin", "post: begin", "post"],
  ["renderer.post", "prepare", "post: prepare", "post"],
  ["renderer.post", "copyScene", "post: copy scene", "post"],
  ["renderer.post", "finish", "post: finish", "post"],
  ["renderer.gl", "render", "three.js render", "scene"],
];

/**
 * Pure function. Follows a dotted path from a root object.
 *
 * @param {object} root
 * @param {string} path - "renderer.shadows"
 * @returns {object|undefined} undefined when any step is missing
 *
 * @example at({a: {b: 5}}, "a.b") // 5
 * @example at({a: {}}, "a.b.c") // undefined
 * @example at({a: 1}, "") // {a: 1} (the root itself)
 */
export const at = (root, path) => path ? path.split(".").reduce((o, k) => o?.[k], root) : root;

/**
 * Pure function. Whether a value is something the system search must not walk into: three.js objects, DOM nodes, collections, typed arrays.
 *
 * @param {unknown} v
 * @returns {boolean}
 *
 * @example isForeign(new Map()) // true
 * @example isForeign({update() {}}) // false
 * @example isForeign({isMesh: true, isObject3D: true}) // true
 */
export const isForeign = v => v instanceof Map || v instanceof Set || Array.isArray(v) || ArrayBuffer.isView(v) || v instanceof ArrayBuffer
  || typeof Node !== "undefined" && v instanceof Node || !!(v.isObject3D || v.isMaterial || v.isBufferGeometry || v.isTexture || v.isRenderTarget);

export class Profiler {
  /** @param {object} game - the Game */
  constructor(game) {
    this.game = game;
    this.on = false;
    /** Milliseconds a window lasts before it is published; the probe script sets 0 to get one snapshot per frame. */
    this.windowMs = WINDOW_MS;
    /** The newest published figures, or null before the first window ends. See `publish`. */
    this.snapshot = null;
    this.reset();
  }

  /** Command. Clears every figure (not the wrappers). */
  reset() {
    this.names = []; this.phaseOf = []; this.ids = new Map();
    this.self = new Float64Array(MAX_PROBES); // ms of the frame being timed, per probe
    this.sum = new Float64Array(MAX_PROBES); this.max = new Float64Array(MAX_PROBES); this.calls = new Float64Array(MAX_PROBES); // the window
    this.child = new Float64Array(MAX_DEPTH + 1); this.depth = 0; this.phase = "frame";
    this.frames = 0; this.cpu = 0; this.cpuMax = 0;
    this.intervals = new Ring(RING_FRAMES); this.stamps = new Ring(RING_FRAMES, Float64Array); this.lastNow = 0; this.windowStart = 0;
    this.worst = {ms: 0, at: 0, parts: []}; this.frameStart = 0;
    this.rates = {at: 0, gen: 0, deep: 0, mesh: 0};
    this.gpuLabels = {}; this.gpuFrames = 0; this.glowAt = -Infinity; this.glow = 0;
    this.wrapped = []; this.seen = new Set(); this.inRender = false;
    this.snapshot = null;
  }

  /** Command. Wraps every system and starts timing. Safe to call twice. */
  start() {
    if (this.on) return;
    this.on = true; this.reset();
    const g = this.game, gl = g.renderer.gl.getContext();
    this.gpu = new GpuTimer(gl);
    this.wrapRoot(g, "frame", "frame (game.js)", "frame", {frame: true});
    this.wrapRoot(g, "update", "update (game.js)", "update");
    this.wrapRoot(g, "draw", "draw (game.js)", "draw");
    this.sweep();
    this.windowStart = performance.now();
  }

  /** Command. Takes every wrapper off and frees the timer queries. Safe to call twice. */
  stop() {
    if (!this.on) return;
    this.on = false;
    for (const {obj, method, own, orig} of this.wrapped.reverse()) { if (own) obj[method] = orig; else delete obj[method]; }
    this.wrapped = [];
    this.gpu?.dispose(); this.gpu = null;
    this.snapshot = null;
  }

  /** Command. Looks for systems and steps not yet timed (some are made later, such as the post-processing). Called when started and once per window. */
  sweep() {
    const g = this.game;
    this.seen.clear(); // objects that were replaced (a new world) must not stay held here
    this.discover(g, "", DISCOVER_DEPTH);
    for (const [path, method, name, gpu] of EXTRA_PROBES) {
      const obj = at(g, path);
      if (obj && typeof obj[method] === "function") this.wrapMethod(obj, method, name, {gpu});
    }
  }

  /** Command. Wraps `update` and `draw` of every object below `root` that has them. */
  discover(root, label, depth) {
    for (const key of Object.keys(root)) {
      const v = root[key];
      if (!v || typeof v !== "object" || this.seen.has(v) || v === this.game.renderer || isForeign(v)) continue;
      this.seen.add(v);
      const name = label ? `${label}.${key}` : key;
      for (const m of SYSTEM_METHODS) if (typeof v[m] === "function") this.wrapMethod(v, m, m === "update" ? name : `${name}.${m}`);
      if (depth > 1 && !NO_DESCEND.has(key)) this.discover(v, name, depth - 1);
    }
  }

  /** Probe slot of a name (made on first use). */
  idOf(name) {
    let id = this.ids.get(name);
    if (id === undefined) {
      id = this.names.length;
      if (id >= MAX_PROBES) throw new Error(`perf: more than ${MAX_PROBES} timed systems (MAX_PROBES in perf/profiler.js is the size of the figure arrays)`);
      this.names.push(name); this.phaseOf.push(null); this.ids.set(name, id);
    }
    return id;
  }

  /**
   * Command. Replaces `obj[method]` with a timed copy. `opts.gpu` names the GPU step the call belongs to.
   * @param {object} obj @param {string} method @param {string} name - shown in the panel
   * @param {{gpu?: string|null, phase?: string, frame?: boolean}} [opts]
   */
  wrapMethod(obj, method, name, opts = {}) {
    const orig = obj[method];
    if (typeof orig !== "function" || orig.perfWrapped) return;
    const prof = this, id = this.idOf(name), {gpu, phase} = opts, own = Object.prototype.hasOwnProperty.call(obj, method);
    const isScene = name === "three.js render", marksRender = name === "renderer.render";
    const wrapped = function (...args) {
      const d = prof.depth++, outerPhase = prof.phase, outerRender = prof.inRender;
      prof.child[d + 1] = 0;
      if (marksRender) prof.inRender = true;
      if (phase) prof.phase = phase;
      if (prof.phaseOf[id] === null) prof.phaseOf[id] = prof.phase;
      const token = gpu && prof.gpu ? prof.gpu.begin(isScene && !prof.inRender ? "extra views" : gpu) : null;
      const t0 = performance.now();
      try { return orig.apply(this, args); }
      finally {
        const dt = performance.now() - t0;
        prof.gpu?.end(token);
        prof.depth = d; prof.phase = outerPhase; prof.inRender = outerRender;
        prof.self[id] += dt - prof.child[d + 1]; prof.child[d] += dt; prof.calls[id]++;
      }
    };
    wrapped.perfWrapped = true;
    obj[method] = wrapped;
    this.wrapped.push({obj, method, own, orig});
  }

  /** Command. Wraps `game.frame` so each frame's figures are closed when it ends, and `game.update` / `game.draw` as phase roots. */
  wrapRoot(g, method, name, phase, {frame = false} = {}) {
    this.wrapMethod(g, method, name, {phase});
    if (!frame) return;
    const timed = g[method], prof = this;
    const closing = function (now) {
      prof.beginFrame(now);
      try { return timed.call(this, now); }
      finally { prof.endFrame(now); }
    };
    closing.perfWrapped = true;
    g[method] = closing;
    this.wrapped.push({obj: g, method, own: true, orig: timed});
  }

  /** Command. A frame starts: the shadow of one GPU frame, and the render flag. */
  beginFrame() { this.frameStart = performance.now(); this.gpu?.nextFrame(); }

  /** Command. A frame ends: adds its figures to the window and publishes when the window is over. */
  endFrame(now) {
    const end = performance.now();
    if (this.lastNow && now - this.lastNow < IDLE_GAP_MS) { this.intervals.push(now - this.lastNow); this.stamps.push(end); }
    this.lastNow = now;
    this.frames++;
    const cpu = end - this.frameStart;
    this.cpu += cpu; if (cpu > this.cpuMax) this.cpuMax = cpu;
    for (let i = 0; i < this.names.length; i++) {
      const ms = this.self[i];
      this.sum[i] += ms; if (ms > this.max[i]) this.max[i] = ms;
    }
    if (cpu > this.worst.ms || end - this.worst.at > WORST_FRAME_SECONDS * 1000) this.worst = {ms: cpu, at: end, parts: this.partsOfFrame()};
    this.self.fill(0, 0, this.names.length);
    this.gpu?.collect();
    if (end - this.windowStart >= this.windowMs) this.publish(end);
  }

  /**
   * Query. The frame times (ms between two frames) of the last STATS_SECONDS seconds.
   * @param {number} end - performance.now()
   * @returns {number[]}
   */
  recentIntervals(end) {
    const out = [], times = this.stamps.values(), ms = this.intervals.values();
    for (let i = 0; i < ms.length; i++) if (end - times[i] <= STATS_SECONDS * 1000) out.push(ms[i]);
    return out;
  }

  /** Query. This frame's self times as [name, ms] pairs, biggest first (what the worst frame keeps). */
  partsOfFrame() {
    return this.names.map((n, i) => [n, this.self[i]]).filter(([, ms]) => ms >= 0.05).sort((a, b) => b[1] - a[1]);
  }

  /**
   * Command. Turns the window into `this.snapshot`: per-frame means by system and phase, frame statistics, GPU steps, counters.
   * @param {number} end - performance.now()
   */
  publish(end) {
    const g = this.game, n = this.frames || 1, seconds = (end - this.windowStart) / 1000;
    const byPhase = {update: {}, draw: {}, frame: {}};
    for (let i = 0; i < this.names.length; i++) {
      if (!this.calls[i]) continue;
      byPhase[this.phaseOf[i] ?? "frame"][this.names[i]] = {ms: this.sum[i] / n, max: this.max[i], calls: this.calls[i] / n};
    }
    const gpuFrames = this.gpu?.take() ?? [], labels = {};
    for (const f of gpuFrames) for (const [k, ms] of Object.entries(f)) labels[k] = (labels[k] ?? 0) + ms / gpuFrames.length;
    const info = g.renderer.gl.info, intervals = this.recentIntervals(end);
    const meanInterval = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : NaN;
    const world = g.world, stats = world.stats, prev = this.rates;
    const perSecond = (now, before) => prev.at ? (now - before) / seconds : 0; // 0 in the first window: there is no earlier count
    const rates = {gen: perSecond(stats.genJobs, prev.gen), deep: perSecond(stats.deepJobs, prev.deep), mesh: perSecond(stats.meshJobs, prev.mesh)};
    this.rates = {at: end, gen: stats.genJobs, deep: stats.deepJobs, mesh: stats.meshJobs};
    const meshApplied = this.calls[this.ids.get("mesh upload")] ?? 0;
    if (end - this.glowAt > GLOW_PERIOD_S * 1000) { this.glowAt = end; this.glow = this.countGlow(); }
    const mem = performance.memory;
    this.snapshot = {
      at: end, seconds, frames: this.frames, fps: this.frames / seconds,
      frame: {interval: meanInterval, cpu: this.cpu / n, cpuMax: this.cpuMax, worst1: worstMean(intervals), p99: percentile(intervals, 99), max: intervals.length ? Math.max(...intervals) : NaN, samples: intervals.length},
      update: byPhase.update, draw: byPhase.draw, frameRest: byPhase.frame,
      worstFrame: this.worst,
      gpu: this.gpu?.available ? {frames: gpuFrames.length, total: Object.values(labels).reduce((a, b) => a + b, 0), labels} : null,
      gl: {calls: info.render.calls, triangles: info.render.triangles, points: info.render.points, lines: info.render.lines, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0},
      counts: {
        lights: g.renderer.uniforms.uLights.value.filter(l => l.w > 0).length, glow: this.glow, mobs: g.mobs.list.length, projectiles: g.projectiles.list.length, particles: g.particles.n, drops: g.drops.list?.length ?? 0,
        sceneObjects: g.renderer.scene.children.length, sections: g.renderer.chunkGroup.children.length,
      },
      chunks: {columns: world.columns.size, pending: stats.pending, gen: rates.gen, deep: rates.deep, mesh: rates.mesh, uploaded: meshApplied / seconds, workers: world.pool.length},
      heap: mem ? mem.usedJSHeapSize : null,
    };
    this.frames = 0; this.cpu = 0; this.cpuMax = 0; this.windowStart = end;
    this.sweep(); // systems made since the last window (a new world, the post-processing)
    this.sum.fill(0); this.max.fill(0); this.calls.fill(0);
  }

  /**
   * Query (visits every block of a cube round the player). How many light-giving blocks stand within GLOW_RADIUS blocks.
   * @returns {number}
   */
  countGlow() {
    const {world, player} = this.game, b = player.body, x0 = Math.floor(b.x), y0 = Math.floor(b.y), z0 = Math.floor(b.z);
    let n = 0;
    for (let y = y0 - GLOW_RADIUS; y <= y0 + GLOW_RADIUS; y++) for (let z = z0 - GLOW_RADIUS; z <= z0 + GLOW_RADIUS; z++) for (let x = x0 - GLOW_RADIUS; x <= x0 + GLOW_RADIUS; x++) {
      if (blocks[world.getBlock(x, y, z)]?.light > 0) n++;
    }
    return n;
  }
}
