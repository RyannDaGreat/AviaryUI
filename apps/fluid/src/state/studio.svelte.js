/**
 * The studio: owns the Fluid, the frame loop, pointer strokes (multi-touch, pen pressure), emitters, demo scenes,
 * undo/redo, files, recording and snapshots. UI components read its $state fields and call its commands.
 */
import {Fluid, pigmentTerms, hexToLinear} from "../engine/fluid.js";
import {defaultParams, sanitizeParams} from "./params.js";
import {defaultBrush, brushSplat, emitterSplat, clipSegment} from "./brush.js";
import {saveFile, openFile, TYPES} from "../io/files.js";
import {encodeScene, decodeScene} from "../io/scenefile.js";
import {fitImage, loadImageFile, hasTransparency, darkToAlpha} from "../io/images.js";
import {SCENES} from "../scenes/index.js";

const MAX_STEP = 1 / 30;  // seconds: a longer frame (tab in background, a hitch) is cut, because one huge step would tear the fluid apart
const FPS_SMOOTHING = 0.05;  // weight of the newest frame in the frame-rate readout
const RECORD_FPS = 60;
const RECORD_BITS = 16_000_000;  // bits per second: fine smoke needs a high rate or it turns to blocks

/**
 * Pure function. Deep copy of plain data.
 *
 * @param {any} value
 * @returns {any}
 *
 * @example clone({a: [1]}).a[0] // 1
 */
const clone = value => structuredClone($state.snapshot(value));

/**
 * Pure function. A seeded random generator (mulberry32), so demo scenes look the same every time.
 *
 * @param {number} seed
 * @returns {() => number} uniform in [0, 1)
 *
 * @example seeded(1)() === seeded(1)() // true
 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Studio {
  params = $state(defaultParams());
  brush = $state(defaultBrush());
  emitters = $state([]);
  playing = $state(true);
  fps = $state(0);
  sizes = $state({sim: [0, 0], dye: [0, 0]});
  pointers = $state(0);
  recording = $state(false);
  recordSeconds = $state(0);
  demo = $state(null);  // id of the running demo scene, or null
  error = $state(null);  // message of the last failure, shown in a dialog
  notice = $state("");  // short status message
  undoCount = $state(0);
  redoCount = $state(0);
  ready = $state(false);

  fluid = null;
  canvas = null;
  strokes = new Map();  // pointerId -> {last: [u, v], pos: [u, v], pressure, velocity}
  undoStack = [];
  redoStack = [];
  paramGesture = null;  // params before a slider drag
  frameRequest = 0;
  lastTime = 0;
  stepOnce = false;
  snapshotWaiters = [];
  recorder = null;
  sceneUpdate = null;  // per-frame function of the running demo
  sceneTime = 0;
  booted = false;
  sceneRandom = seeded(1);
  redrawNeeded = true;  // fields changed while paused (undo, load, clear): draw the next frame
  drawnKey = "";  // parameters and canvas size of the last drawn frame
  warp = 1;  // simulation steps per frame: 1 normally; tests on a software GPU raise it (?warp=N) to see a scene evolve  // the first demo, opened at start, is not an undoable edit

  /**
   * Command. Start the GPU fluid on a canvas and run the frame loop.
   *
   * @param {HTMLCanvasElement} canvas
   */
  attach(canvas) {
    this.canvas = canvas;
    this.fitCanvas();
    this.fluid = new Fluid(canvas);
    this.fluid.configure(this.params.simRes, this.params.dyeRes, canvas.width / canvas.height);
    this.sizes = this.fluid.sizes;
    this.ready = true;
    const loop = now => {
      this.frameRequest = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.frameRequest = requestAnimationFrame(loop);
  }

  /** Command. Stop the loop and free the recorder. */
  detach() {
    cancelAnimationFrame(this.frameRequest);
    this.recorder?.stop();
  }

  /** Command. Size the canvas to its box in device pixels. Returns true when the size changed. */
  fitCanvas() {
    const c = this.canvas, dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width === w && c.height === h) return false;
    c.width = w;
    c.height = h;
    return true;
  }

  /**
   * Command. One animation frame: resize, strokes, emitters, demo update, step, render, snapshot hand-off.
   *
   * @param {number} now - rAF time, ms
   */
  frame(now) {
    const fluid = this.fluid;
    const raw = this.lastTime ? (now - this.lastTime) / 1000 : 1 / 60;
    this.lastTime = now;
    if (raw > 0) this.fps = this.fps ? this.fps + (1 / raw - this.fps) * FPS_SMOOTHING : 1 / raw;
    if (this.fitCanvas() || fluid.simShort !== this.params.simRes || fluid.dyeShort !== this.params.dyeRes) {
      fluid.configure(this.params.simRes, this.params.dyeRes, this.canvas.width / this.canvas.height);
      this.sizes = fluid.sizes;
    }
    const running = this.playing || this.stepOnce;
    const dt = Math.min(raw, MAX_STEP) * this.params.speed;
    this.applyStrokes(Math.min(raw, MAX_STEP));
    if (running && dt > 0) {
      this.sceneTime += dt;
      for (const e of this.emitters) {
        const splat = emitterSplat(e, this.sceneTime, dt, fluid.aspect);
        if (splat) fluid.splat(splat);
      }
      for (let i = 0; i < this.warp; i++) {
        if (i > 0) {
          this.sceneTime += dt;
          for (const e of this.emitters) { const splat = emitterSplat(e, this.sceneTime, dt, fluid.aspect); if (splat) fluid.splat(splat); }
        }
        this.sceneUpdate?.(this.sceneContext(), dt, this.sceneTime);
        fluid.step(dt, this.params);
      }
      this.stepOnce = false;
    }
    // A paused, untouched picture is drawn once, not every frame (saves the GPU and the battery).
    const key = `${JSON.stringify(this.params)}|${this.canvas.width}x${this.canvas.height}`;
    if (running || this.strokes.size || this.redrawNeeded || key !== this.drawnKey || this.snapshotWaiters.length || this.recording) {
      fluid.render(this.params);
      this.drawnKey = key;
      this.redrawNeeded = false;
    }
    if (this.recording && this.recorder) this.recordSeconds = (performance.now() - this.recordStart) / 1000;
    if (this.snapshotWaiters.length) {
      const waiters = this.snapshotWaiters.splice(0);
      this.canvas.toBlob(blob => waiters.forEach(w => w(blob)), "image/png");  // same task as the draw, so the drawing buffer is still there
    }
  }

  // ---- Pointer strokes -------------------------------------------------------------------------------------------

  /**
   * Pure function of the canvas box. Pointer event to uv (y up).
   *
   * @param {PointerEvent} e
   * @returns {number[]}
   */
  toUv(e) {
    const r = this.canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
  }

  /**
   * Pure function. Pressure of a pointer: pens report it; mouse and touch count as full.
   *
   * @param {PointerEvent} e
   * @returns {number}
   */
  pressureOf(e) {
    return e.pointerType === "pen" ? Math.max(0.05, e.pressure) : 1;
  }

  /**
   * Command. Begin a stroke (or place a source) for a pointer.
   *
   * @param {PointerEvent} e
   */
  pointerDown(e) {
    if (!this.fluid) return;
    const uv = this.toUv(e);
    if (this.strokes.size === 0) this.record("Stroke", {field: true, emitters: this.brush.tool === "source", params: true});
    if (this.sceneUpdate && SCENES.find(s => s.id === this.demo)?.loops) {
      this.sceneUpdate = null;  // a looping demo wipes the tank when it restarts; stop it so the user's painting stays (undo brings it back)
      this.notice = "Demo loop stopped: your painting stays";
    }
    this.strokes.set(e.pointerId, {start: uv, last: uv, pos: uv, pressure: this.pressureOf(e), velocity: [0, 0], time: e.timeStamp});
    this.pointers = this.strokes.size;
  }

  /**
   * Command. Move a pointer's stroke; coalesced events keep fast strokes smooth.
   *
   * @param {PointerEvent} e
   */
  pointerMove(e) {
    const s = this.strokes.get(e.pointerId);
    if (!s) return;
    s.pos = this.toUv(e);
    s.pressure = this.pressureOf(e);
  }

  /**
   * Command. End a pointer's stroke. A source placed with the Source tool aims along the drag.
   *
   * @param {PointerEvent} e
   */
  pointerUp(e) {
    const s = this.strokes.get(e.pointerId);
    if (!s) return;
    if (this.brush.tool === "source") this.placeSource(s.start, this.toUv(e));
    this.strokes.delete(e.pointerId);
    this.pointers = this.strokes.size;
  }

  /**
   * Command. Add an emitter at a point, aimed from start to end (straight up for a click).
   *
   * @param {number[]} start - uv
   * @param {number[]} end - uv
   */
  placeSource(start, end) {
    const a = this.fluid.aspect;
    const dx = (end[0] - start[0]) * a, dy = end[1] - start[1];
    const length = Math.hypot(dx, dy);
    const b = this.brush;
    this.emitters.push({x: start[0], y: start[1], angle: length > 0.01 ? Math.atan2(dx, dy) * 180 / Math.PI : 0, speed: Math.max(0.4, length * 4) * b.strength,
      size: b.size * 0.6, tool: b.modes.source, color: b.color, flow: b.flow * 0.5, hardness: b.hardness});
  }

  /** Command. Remove every placed source (recorded for undo). */
  clearSources() {
    this.record("Remove sources", {emitters: true});
    this.emitters = [];
  }

  /**
   * Command. Turn each live stroke's motion since the last frame into a splat.
   *
   * @param {number} dt - real seconds since the last frame
   */
  applyStrokes(dt) {
    const aspect = this.fluid.aspect;
    for (const s of this.strokes.values()) {
      const velocity = [(s.pos[0] - s.last[0]) * aspect / dt, (s.pos[1] - s.last[1]) / dt];
      s.velocity = s.velocity.map((v, i) => v * 0.5 + velocity[i] * 0.5);  // smooth jitter from uneven event timing
      const inside = clipSegment(s.last, s.pos);
      const splat = inside && brushSplat(this.brush, {p0: inside[0], p1: inside[1], dt, velocity: s.velocity, pressure: s.pressure, aspect});
      if (splat) this.fluid.splat(splat);
      s.last = s.pos;
    }
  }

  /**
   * Command. Pick a tool; the brush colour becomes that tool's own remembered colour (smoke stays pale, ink stays dark).
   *
   * @param {string} id
   */
  setTool(id) {
    const b = this.brush;
    b.colors ??= defaultBrush().colors;
    if (b.colors[b.tool] !== undefined) b.colors[b.tool] = b.color;
    b.tool = id;
    if (b.colors[id] !== undefined) b.color = b.colors[id];
  }

  // ---- History ---------------------------------------------------------------------------------------------------

  /**
   * Command. Remember the current state before an edit, for undo.
   *
   * @param {string} label
   * @param {{field?: boolean, params?: boolean, emitters?: boolean, brush?: boolean}} what - which parts the edit changes
   */
  record(label, what) {
    this.undoStack.push(this.capture(label, what));
    this.dropRedo();
    this.trim();
    this.syncCounts();
  }

  /**
   * Command (snapshot allocates GPU memory). Capture the chosen parts of the current state.
   *
   * @param {string} label
   * @param {Object} what
   * @returns {Object} history entry
   */
  capture(label, what) {
    return {label, field: what.field ? this.fluid.snapshot() : null, params: what.params ? clone(this.params) : null,
      emitters: what.emitters ? clone(this.emitters) : null, demo: what.params ? this.demo : undefined, updating: what.params ? !!this.sceneUpdate : undefined};
  }

  /**
   * Command. Put a history entry's parts back.
   *
   * @param {Object} entry
   */
  apply(entry) {
    this.redrawNeeded = true;
    if (entry.field) { this.fluid.restore(entry.field); this.fluid.disposeSnapshot(entry.field); }
    if (entry.params) this.params = entry.params;
    if (entry.emitters) this.emitters = entry.emitters;
    if (entry.demo !== undefined) this.setDemo(entry.demo);
    if (entry.updating === false) this.sceneUpdate = null;  // the demo's loop was stopped by a stroke when this state was captured: redo keeps it stopped
  }

  /** Command. Undo the last edit. */
  undo() { this.travel(this.undoStack, this.redoStack); }

  /** Command. Redo the last undone edit. */
  redo() { this.travel(this.redoStack, this.undoStack); }

  /**
   * Command. Move one entry from one stack to the other, swapping it with the current state.
   *
   * @param {Object[]} from
   * @param {Object[]} to
   */
  travel(from, to) {
    const entry = from.pop();
    if (!entry) return;
    to.push(this.capture(entry.label, {field: !!entry.field, params: !!entry.params, emitters: !!entry.emitters}));
    this.apply(entry);
    this.trim();
    this.syncCounts();
    this.notice = `${from === this.undoStack ? "Undo" : "Redo"}: ${entry.label}`;
  }

  /** Command. Forget the redo stack, freeing its snapshots. */
  dropRedo() {
    for (const e of this.redoStack) if (e.field) this.fluid.disposeSnapshot(e.field);
    this.redoStack = [];
  }

  /** Command. Drop the oldest field snapshots past the GPU memory budget. */
  trim() {
    const capacity = this.fluid.snapshotCapacity;
    const fields = () => [...this.undoStack, ...this.redoStack].filter(e => e.field).length;
    while (fields() > capacity) {
      const oldest = this.undoStack.find(e => e.field) ?? this.redoStack.find(e => e.field);
      this.fluid.disposeSnapshot(oldest.field);
      oldest.field = null;
      if (!oldest.params && !oldest.emitters) this.undoStack.splice(this.undoStack.indexOf(oldest), 1);
    }
  }

  /** Command. Update the undo/redo counts the UI shows. */
  syncCounts() {
    this.undoCount = this.undoStack.length;
    this.redoCount = this.redoStack.length;
  }

  /**
   * Command. Change one parameter. During a slider drag (final = false) only the first change is recorded.
   *
   * @param {string} key
   * @param {any} value
   * @param {boolean} [final=true] - false while a drag continues
   */
  setParam(key, value, final = true) {
    if (!this.paramGesture) this.paramGesture = clone(this.params);
    this.params[key] = value;
    if (final) {
      const before = this.paramGesture;
      this.paramGesture = null;
      if (JSON.stringify(before[key]) === JSON.stringify(value)) return;
      this.undoStack.push({label: "Change setting", field: null, params: before, emitters: null});
      this.dropRedo();
      this.syncCounts();
    }
  }

  // ---- Scenes ------------------------------------------------------------------------------------------------------

  /**
   * Query. Helpers a demo scene uses to set itself up and animate.
   *
   * @returns {Object}
   */
  sceneContext() {
    const fluid = this.fluid;
    const [w, h] = [fluid.dye.width, fluid.dye.height];
    return {
      fluid, aspect: fluid.aspect, width: w, height: h, params: this.params, time: this.sceneTime,
      pigment: pigmentTerms, linear: hexToLinear,
      splat: s => fluid.splat(s),
      /** Draw with a 2D canvas the size of the dye field (y down, like any canvas) and pour it in as pigment. */
      paintDye: (draw, options) => fluid.imageToDye(drawCanvas(w, h, draw), {replace: false, ...options}),
      /** Draw walls with a 2D canvas: anything opaque becomes wall. */
      paintWalls: draw => fluid.imageToWalls(drawCanvas(w, h, draw)),
      addEmitter: e => this.emitters.push(e),
      clear: what => fluid.clear(what),
      random: this.sceneRandom,  // one seeded stream per demo load, so update() gets new numbers each step
    };
  }

  /**
   * Command. Make a demo the running scene (or none), attaching its per-frame update.
   *
   * @param {string|null} id
   */
  setDemo(id) {
    this.demo = id;
    this.sceneUpdate = id ? SCENES.find(s => s.id === id)?.update ?? null : null;
  }

  /**
   * Command. Load a demo scene: reset the fields and parameters, then run its setup. Undoable.
   *
   * @param {string} id
   */
  loadDemo(id) {
    const scene = SCENES.find(s => s.id === id);
    if (!scene) throw new Error(`No demo scene "${id}"`);
    if (this.booted) this.record(`Open ${scene.name}`, {field: true, params: true, emitters: true});
    this.booted = true;
    this.params = sanitizeParams(scene.params).params;
    if (scene.brush) Object.assign(this.brush, scene.brush);
    this.fluid.configure(this.params.simRes, this.params.dyeRes, this.canvas.width / this.canvas.height);
    this.sizes = this.fluid.sizes;
    this.fluid.clear({dye: true, velocity: true, walls: true});
    this.emitters = [];
    this.sceneTime = 0;
    this.sceneRandom = seeded(1);
    this.setDemo(id);
    scene.setup?.(this.sceneContext());
    this.redrawNeeded = true;
    this.notice = scene.name;
  }

  /** Command. Clear the canvas to an empty tank with the current settings. Undoable. */
  newScene() {
    this.record("New", {field: true, emitters: true, params: true});
    this.redrawNeeded = true;
    this.fluid.clear({dye: true, velocity: true, walls: true});
    this.emitters = [];
    this.setDemo(null);
  }

  /**
   * Command. Clear chosen fields. Undoable.
   *
   * @param {{dye?: boolean, velocity?: boolean, walls?: boolean}} what
   * @param {string} label
   */
  clearFields(what, label) {
    this.record(label, {field: true});
    this.redrawNeeded = true;
    this.fluid.clear(what);
  }

  /** Command. Save the whole scene (fields, settings, sources) to a .pfluid file. */
  async saveScene() {
    const blob = await encodeScene({app: "penguin-fluid", params: clone(this.params), brush: clone(this.brush), emitters: clone(this.emitters), demo: this.demo, time: this.sceneTime},
      this.fluid.exportFields());
    if (await saveFile(blob, `${this.demo ?? "fluid"}-scene.pfluid`, TYPES.scene)) this.notice = "Scene saved";
  }

  /** Command. Open a .pfluid scene file. Undoable. */
  async openScene() {
    const file = await openFile(TYPES.scene);
    if (!file) return;
    const {meta, fields} = await decodeScene(file);
    const {params, unknown} = sanitizeParams(meta.params);
    this.record("Open scene", {field: true, params: true, emitters: true});
    this.params = params;
    if (meta.brush) Object.assign(this.brush, meta.brush);
    this.emitters = meta.emitters ?? [];
    this.sceneTime = meta.time ?? 0;
    this.fluid.configure(params.simRes, params.dyeRes, this.canvas.width / this.canvas.height);
    this.fluid.importFields(fields);
    this.redrawNeeded = true;
    this.setDemo(SCENES.some(s => s.id === meta.demo) ? meta.demo : null);
    this.notice = unknown.length ? `Opened ${file.name}; ignored unknown settings: ${unknown.join(", ")}` : `Opened ${file.name}`;
  }

  /**
   * Query. The current settings as a preset object.
   *
   * @param {string} name
   * @returns {Object}
   */
  presetOf(name) {
    return {app: "penguin-fluid-preset", name, params: clone(this.params), brush: clone(this.brush)};
  }

  /**
   * Command. Apply a preset's settings (fields stay). Undoable.
   *
   * @param {Object} preset - {params, brush}
   */
  applyPreset(preset) {
    const {params, unknown} = sanitizeParams(preset.params);
    this.record(`Preset ${preset.name ?? ""}`.trim(), {params: true});
    this.params = params;
    if (preset.brush) Object.assign(this.brush, preset.brush);
    this.notice = unknown.length ? `Preset applied; ignored unknown settings: ${unknown.join(", ")}` : `Preset ${preset.name ?? ""} applied`;
  }

  /**
   * Command. Save the current settings as a preset file.
   *
   * @param {string} name
   */
  async exportPreset(name) {
    const blob = new Blob([JSON.stringify(this.presetOf(name), null, 2)], {type: "application/json"});
    if (await saveFile(blob, `${name.replace(/[^\w-]+/g, "-") || "preset"}.json`, TYPES.preset)) this.notice = "Preset saved";
  }

  /**
   * Command. Open a preset file and apply it.
   *
   * @returns {Promise<Object|null>} the preset, or null when cancelled
   */
  async importPreset() {
    const file = await openFile(TYPES.preset);
    if (!file) return null;
    const preset = JSON.parse(await file.text());
    if (preset.app !== "penguin-fluid-preset") throw new Error(`${file.name} is not a Penguin Fluid preset.`);
    this.applyPreset(preset);
    return preset;
  }

  /**
   * Command. Pour an image file into the fluid. Undoable.
   *
   * @param {File} file
   * @param {{as: "dye"|"glow"|"walls", fit: "cover"|"contain", density: number}} options
   */
  async importImage(file, options) {
    const image = await loadImageFile(file);
    const [w, h] = [this.fluid.dye.width, this.fluid.dye.height];
    const canvas = fitImage(image, w, h, options.fit);
    if (options.as === "walls" && !hasTransparency(image)) darkToAlpha(canvas);  // a picture with no cut-out: its dark shapes are the walls
    this.record("Import image", {field: true});
    this.redrawNeeded = true;
    if (options.as === "walls") this.fluid.imageToWalls(canvas);
    else this.fluid.imageToDye(canvas, {density: options.density, replace: options.as === "dye", glow: options.as === "glow" ? 1 : 0});
    this.notice = `Imported ${file.name}`;
  }

  // ---- Output ------------------------------------------------------------------------------------------------------

  /** Command. Save the next rendered frame as a PNG file. */
  async snapshotPng() {
    const blob = await new Promise(resolve => this.snapshotWaiters.push(resolve));
    if (await saveFile(blob, `penguin-fluid-${Date.now()}.png`, TYPES.png)) this.notice = "Snapshot saved";
  }

  /** Command. Start or stop recording the canvas to a WebM video; stopping saves the file. */
  toggleRecording() {
    if (this.recorder) { this.recorder.stop(); return; }
    const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(t => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error("This browser cannot record WebM video.");
    const recorder = new MediaRecorder(this.canvas.captureStream(RECORD_FPS), {mimeType: type, videoBitsPerSecond: RECORD_BITS});
    const chunks = [];
    recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    recorder.onstop = async () => {
      this.recorder = null;
      this.recording = false;
      const blob = new Blob(chunks, {type: "video/webm"});
      if (await saveFile(blob, `penguin-fluid-${Date.now()}.webm`, TYPES.webm)) this.notice = `Video saved (${byteSize(blob.size)})`;
    };
    recorder.start(1000);
    this.recorder = recorder;
    this.recordStart = performance.now();
    this.recordSeconds = 0;
    this.recording = true;
  }
}

/**
 * Pure function. A byte count for people.
 *
 * @param {number} bytes
 * @returns {string}
 *
 * @example byteSize(32471) // "32 kB"
 * @example byteSize(16046663) // "16.0 MB"
 */
export function byteSize(bytes) {
  return bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} kB` : `${(bytes / 1e6).toFixed(1)} MB`;
}

/**
 * Command (creates a canvas). A canvas of a given size with a drawing on it.
 *
 * @param {number} w
 * @param {number} h
 * @param {(ctx: CanvasRenderingContext2D, w: number, h: number) => void} draw
 * @returns {HTMLCanvasElement}
 */
function drawCanvas(w, h, draw) {
  const canvas = Object.assign(document.createElement("canvas"), {width: w, height: h});
  draw(canvas.getContext("2d"), w, h);
  return canvas;
}
