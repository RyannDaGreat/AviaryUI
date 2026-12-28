/**
 * WebSurge's own window: the real Surge XT interface, drawn by the surge-gui WebAssembly module (JUCE painting into a pixel
 * buffer that this file copies to a canvas). The module holds its own synth, which owns the knob positions the interface
 * draws. It makes no sound: the channels' engines (backend.js) do. This file only reports what the user changed in the window
 * (`poll`) so the app can forward it to the channel's engine and save it with the project.
 *
 * Limits of WebSurge's GUI module that show here:
 *  - it has no way to set a parameter, so a channel's earlier edits are not shown on the knobs when the window opens
 *    (they are heard and saved all the same); only a preset's own values are loaded into it;
 *  - modulation routing edits are not reported (they are not among the parameters it exposes).
 *
 * The module must find the factory patches and the wavetables in its file system BEFORE it starts (Surge scans the folders once).
 */
import {assetUrl, fetchZstd, loadCatalog, loadPack, presetBytes} from "./assets.js";
import {DATA_ROOT, makeDirs} from "./core.js";

/** Where a patch from outside the factory set is written before the window loads it. */
const SCRATCH_PATCH = `${DATA_ROOT}/patches_3rdparty/_window/Loaded.fxp`;
/** The first frames after a patch loads, Surge's editor still settles some knobs: they are not the user's edits. */
const SETTLE_FRAMES = 3;
/** Two knob positions closer than this are the same (float noise from the module). */
const SAME_POSITION = 1e-6;
/** The scale the window starts at (1 is Surge's own size). */
const DEFAULT_ZOOM = 1;
/** The event kinds of the module's `sgui_mouse`. */
const MOUSE = {move: 0, down: 1, up: 2};

/**
 * Pure function. The parameters that differ between two readings: [[index, value], ...].
 *
 * @param {Float32Array} previous
 * @param {Float32Array} current - same length
 * @returns {[number, number][]}
 * @example changedParams(new Float32Array([0, 0.5, 1]), new Float32Array([0, 0.75, 1])) // [[1, 0.75]]
 * @example changedParams(new Float32Array([0.2]), new Float32Array([0.2])) // []
 */
export function changedParams(previous, current) {
  const changes = [];
  for (let index = 0; index < current.length; index++) if (Math.abs(current[index] - previous[index]) > SAME_POSITION) changes.push([index, current[index]]);
  return changes;
}

/**
 * Pure function. The pointer position in the module's own (logical) pixels.
 *
 * @param {{clientX: number, clientY: number}} event
 * @param {{left: number, top: number, width: number, height: number}} box - the canvas on screen (CSS pixels)
 * @param {{width: number, height: number}} canvas - the canvas's pixel size (physical pixels)
 * @param {number} scale - physical pixels per logical pixel
 * @returns {[number, number]}
 * @example pointerPosition({clientX: 110, clientY: 60}, {left: 10, top: 10, width: 500, height: 300}, {width: 1000, height: 600}, 2) // [100, 50]
 */
export function pointerPosition(event, box, canvas, scale) {
  return [(event.clientX - box.left) * (canvas.width / box.width) / scale, (event.clientY - box.top) * (canvas.height / box.height) / scale];
}

/**
 * Query, async. The factory preset a patch name belongs to (the module reports a patch chosen in Surge's own menu by its name).
 *
 * @param {string} name - the patch's file name without extension
 * @returns {Promise<string|null>} preset id, or null when no factory preset has that name
 */
export async function factoryPresetNamed(name) {
  const {presets} = await loadCatalog();
  return presets.find(preset => preset.bank === "Factory" && preset.name.toLowerCase() === name.toLowerCase())?.id ?? null;
}

/** Command. Write a pack's files into an Emscripten file system under the data root. */
function mountPack(FS, pack) {
  for (const file of pack.files) {
    makeDirs(FS, `${DATA_ROOT}/${file.p.slice(0, file.p.lastIndexOf("/"))}`);
    FS.writeFile(`${DATA_ROOT}/${file.p}`, pack.bytes.subarray(file.o, file.o + file.n), {canOwn: true});
  }
}

export class SurgeGui {
  /**
   * Command, async. Load the module, mount the factory patches and wavetables, create the editor.
   *
   * @param {(message: string) => void} onStatus - progress text
   * @returns {Promise<SurgeGui>}
   */
  static async create(onStatus) {
    onStatus("Loading the WebSurge window");
    const [{default: createModule}, wasmBinary, catalog] = await Promise.all([
      import(/* @vite-ignore */ assetUrl("gui/surge-gui.js")),
      fetchZstd("gui/surge-gui.wasm.zst"),
      loadCatalog(),
    ]);
    const module = await createModule({wasmBinary});
    const gui = new SurgeGui(module);
    onStatus("Loading the sounds");
    const packNames = ["wavetables", ...new Set(catalog.presets.filter(preset => preset.bank === "Factory").map(preset => preset.pack))];
    for (const name of packNames) mountPack(module.FS, await loadPack(name));
    if (!gui.sg.init(DATA_ROOT)) throw new Error("WebSurge's window did not start (sgui_init failed)");
    if (gui.sg.patchCount() === 0) throw new Error("WebSurge's window found no patches after mounting them");
    gui.allocate();
    return gui;
  }

  /**
   * Command. Wrap a module (use SurgeGui.create).
   *
   * @param {object} module - the instantiated Emscripten module
   */
  constructor(module) {
    const wrap = (name, ret, args) => module.cwrap(name, ret, args);
    this.module = module;
    this.sg = {
      init: wrap("sgui_init", "number", ["string"]),
      render: wrap("sgui_render", "number", []),
      pixels: wrap("sgui_pixels", "number", []),
      invalidate: wrap("sgui_invalidate", null, []),
      mouse: wrap("sgui_mouse", null, ["number", "number", "number", "number", "number", "number", "number"]),
      wheel: wrap("sgui_wheel", null, ["number", "number", "number", "number", "number", "number", "number"]),
      focus: wrap("sgui_focus", null, ["number"]),
      paramCount: wrap("sgui_param_count", "number", []),
      readParams: wrap("sgui_read_params", null, ["number"]),
      loadPatch: wrap("sgui_load_patch_path", "number", ["string", "string"]),
      patchName: wrap("sgui_dbg_patch_name", "string", []),
      patchCount: wrap("sgui_patch_count", "number", []),
      macroCount: wrap("sgui_macro_count", "number", []),
      getMacro: wrap("sgui_get_macro", "number", ["number"]),
      setScale: wrap("sgui_set_scale", null, ["number"]),
      width: wrap("sgui_width", "number", []),
      height: wrap("sgui_height", "number", []),
      canvasWidth: wrap("sgui_canvas_width", "number", []),
      canvasHeight: wrap("sgui_canvas_height", "number", []),
    };
    this.canvas = null;
    this.context2d = null;
    this.image = null;
    this.scale = 1;
    this.zoom = DEFAULT_ZOOM;
    this.paramPointer = 0;
    this.lastParams = null;
    this.lastMacros = null;
    this.settle = 0;
    this.loadedName = "";
    /** Optional callback({params: [[index, value]], macros: [[index, value]]}): the user changed knobs in the window. */
    this.onChange = null;
    /** Optional callback(name): the user chose another patch in Surge's own menu. */
    this.onPatch = null;
    this.running = false;
  }

  /** Command. Allocate the buffer the parameters are read into. */
  allocate() {
    const count = this.sg.paramCount();
    this.paramPointer = this.module._malloc(count * 4);
    this.lastParams = new Float32Array(count);
    this.lastMacros = new Float32Array(this.sg.macroCount());
  }

  /** Command. Start the frame loop (draws into the attached canvas and reports changes). */
  start() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(() => this.frame());
  }

  /** Command. Stop the loop and detach from the canvas (the module stays, so the window can open again quickly). */
  stop() {
    this.running = false;
    this.detach();
  }

  /**
   * Command. Draw into a canvas and take its pointer events. Sizes the canvas for the zoom and the display's pixel density.
   *
   * @param {HTMLCanvasElement} canvas
   */
  attach(canvas) {
    this.detach();
    this.canvas = canvas;
    this.context2d = canvas.getContext("2d", {alpha: false});
    const position = event => pointerPosition(event, canvas.getBoundingClientRect(), canvas, this.scale);
    const modifiers = event => [event.shiftKey ? 1 : 0, event.ctrlKey ? 1 : 0, event.altKey ? 1 : 0];
    const up = event => { this.sg.mouse(MOUSE.up, ...position(event), event.buttons, ...modifiers(event)); canvas.releasePointerCapture?.(event.pointerId); };
    const handlers = {
      pointerdown: event => { canvas.setPointerCapture(event.pointerId); this.sg.mouse(MOUSE.down, ...position(event), event.buttons, ...modifiers(event)); event.preventDefault(); },
      pointermove: event => this.sg.mouse(MOUSE.move, ...position(event), event.buttons, ...modifiers(event)),
      pointerup: up,
      pointercancel: up,
      wheel: event => { this.sg.wheel(...position(event), event.deltaX, event.deltaY, ...modifiers(event)); event.preventDefault(); },
      contextmenu: event => event.preventDefault(),  // Surge draws its own context menus
    };
    for (const [type, handler] of Object.entries(handlers)) canvas.addEventListener(type, handler, {passive: false});  // pointerdown and wheel call preventDefault
    this.handlers = handlers;
    this.applyScale();
  }

  /** Command. Remove the pointer handlers from the canvas. */
  detach() {
    if (!this.canvas) return;
    for (const [type, handler] of Object.entries(this.handlers)) this.canvas.removeEventListener(type, handler);
    this.canvas = null;
  }

  /**
   * Command. Set the zoom (1 is Surge's own size) and size the canvas. The pixel buffer follows the display's density, so
   * Surge's skin is drawn sharp rather than stretched; the CSS size follows the zoom only.
   *
   * @param {number} [zoom]
   */
  applyScale(zoom = this.zoom) {
    this.zoom = zoom;
    this.scale = zoom * (window.devicePixelRatio || 1);
    this.sg.setScale(this.scale);
    const [width, height] = [this.sg.canvasWidth(), this.sg.canvasHeight()];
    if (width <= 0 || height <= 0) throw new Error(`WebSurge's window reported a zero size (${width} x ${height})`);
    Object.assign(this.canvas, {width, height});
    this.canvas.style.width = `${Math.round(this.sg.width() * zoom)}px`;
    this.canvas.style.height = `${Math.round(this.sg.height() * zoom)}px`;
    this.image = this.context2d.createImageData(width, height);
    this.sg.invalidate();
  }

  /** Query. The size of the window at the current zoom in CSS pixels: [width, height]. */
  size() { return [Math.round(this.sg.width() * this.zoom), Math.round(this.sg.height() * this.zoom)]; }

  /** Command. One animation frame: repaint when Surge says it changed, then report what moved. */
  frame() {
    if (!this.running) return;
    if (this.canvas && this.sg.render()) {
      const pointer = this.sg.pixels();
      this.image.data.set(this.module.HEAPU8.subarray(pointer, pointer + this.canvas.width * this.canvas.height * 4));
      this.context2d.putImageData(this.image, 0, 0);
    }
    this.poll();
    requestAnimationFrame(() => this.frame());
  }

  /**
   * Query. The knob positions now: every parameter (0..1) and the macros.
   *
   * @returns {{params: Float32Array, macros: Float32Array}}
   */
  read() {
    this.sg.readParams(this.paramPointer);
    const start = this.paramPointer / 4;
    const params = this.module.HEAPF32.slice(start, start + this.lastParams.length);
    const macros = Float32Array.from({length: this.lastMacros.length}, (_, index) => this.sg.getMacro(index));
    return {params, macros};
  }

  /** Command. Remember the knob positions now as "unchanged", so only later moves are reported. */
  rebase() {
    const {params, macros} = this.read();
    this.lastParams = params;
    this.lastMacros = macros;
  }

  /** Command. Report knob moves since the last frame; a patch chosen in Surge's own menu is reported by name instead. */
  poll() {
    if (this.settle > 0) { this.settle--; this.rebase(); return; }
    const name = this.sg.patchName();
    if (name !== this.loadedName) {
      this.loadedName = name;
      this.rebase();
      this.onPatch?.(name);
      return;
    }
    const {params, macros} = this.read();
    const changed = {params: changedParams(this.lastParams, params), macros: changedParams(this.lastMacros, macros)};
    this.lastParams = params;
    this.lastMacros = macros;
    if (changed.params.length || changed.macros.length) this.onChange?.(changed);
  }

  /**
   * Command, async. Show a preset in the window (its own knob positions). Nothing is reported for the load itself.
   *
   * @param {string} id - preset id
   */
  async loadPreset(id) {
    const {bytes, name} = await presetBytes(id);
    const {FS} = this.module;
    makeDirs(FS, SCRATCH_PATCH.slice(0, SCRATCH_PATCH.lastIndexOf("/")));
    FS.writeFile(SCRATCH_PATCH, bytes);
    if (!this.sg.loadPatch(SCRATCH_PATCH, name)) throw new Error(`WebSurge's window refused the preset "${id}"`);
    this.loadedName = this.sg.patchName();
    this.settle = SETTLE_FRAMES;
    this.sg.invalidate();
  }
}

let guiJob = null;

/**
 * Query, async. The one window module of the page, created on first use.
 *
 * @param {(message: string) => void} onStatus
 * @returns {Promise<SurgeGui>}
 */
export function loadGui(onStatus) {
  guiJob ??= SurgeGui.create(onStatus).catch(error => { guiJob = null; throw error; });
  return guiJob;
}
