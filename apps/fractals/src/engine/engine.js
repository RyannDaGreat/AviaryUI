/**
 * The render loop. Each animation frame it packs the scene into uniforms; if anything changed it draws a fast
 * low-resolution frame (adaptive resolution), otherwise it adds one full-resolution sample to the running average
 * (progressive refinement) until the sample target is reached, then it rests and uses no GPU.
 */
import {packUniforms} from "./scene.js";
import {SLOT_COUNT} from "./layout.js";

/** How fast the resolution scale reacts, per frame, to a frame that is too slow or fast enough. */
const SCALE_DOWN = 0.88, SCALE_UP = 1.04;
/** A frame within this share of the target time counts as on time. */
const ON_TIME_BAND = 0.15;
/** Milliseconds between probe passes while the picture changes. A probe stalls the pipeline, so it is not run every frame. */
const PROBE_INTERVAL_MS = 120;
/** Weight of the newest frame in the frame-time average. */
const FRAME_AVERAGE = 0.15;

/**
 * Pure function. Next resolution scale from the last frame time: shrink when late, grow slowly when early.
 *
 * @param {number} scale - Current scale (0 to 1)
 * @param {number} frameMs - Smoothed frame time
 * @param {number} targetMs - Wanted frame time
 * @param {number} minScale - Smallest scale (one pixel in each direction)
 * @returns {number}
 *
 * @example nextScale(1, 66, 33, 0.01).toFixed(2) // "0.88"
 * @example nextScale(0.5, 20, 33, 0.01).toFixed(2) // "0.52"
 * @example nextScale(0.5, 33, 33, 0.01) // 0.5
 */
export function nextScale(scale, frameMs, targetMs, minScale) {
  if (frameMs > targetMs * (1 + ON_TIME_BAND)) return Math.max(minScale, scale * SCALE_DOWN);
  if (frameMs < targetMs * (1 - ON_TIME_BAND)) return Math.min(1, scale * SCALE_UP);
  return scale;
}

export class Engine {
  /**
   * Command. Builds an engine for a canvas.
   *
   * @param {HTMLCanvasElement} canvas - Display canvas (its pixel size is set by the engine)
   * @param {object} options - {getScene: () => scene, getSettings: () => settings, onStats: (stats) => void}
   */
  constructor(canvas, {getScene, getSettings, onStats = () => {}}) {
    this.canvas = canvas;
    this.getScene = getScene;
    this.getSettings = getSettings;
    this.onStats = onStats;
    this.scale = 1;
    this.samples = 0;
    this.frameMs = 33;
    this.lastTime = 0;
    this.lastUniforms = new Float32Array(SLOT_COUNT * 4);
    this.probeResult = {hitT: -1, surfaceD: 1};
    this.lastProbe = 0;
    this.moving = true;
    this.paused = false;
    this.focus = null;
    this.stats = {};
    this.generation = 0;
  }

  /**
   * Command. Takes a ready renderer and starts the loop.
   *
   * @param {object} renderer - A renderer from backends.js (interface in gl-renderer.js)
   */
  async start(renderer) {
    this.renderer = renderer;
    this.renderer.onLost = state => { this.stats.status = state === "lost" ? "Graphics context lost" : "Graphics context restored"; this.samples = 0; this.onStats(this.stats); };
    await this.renderer.ready;
    this.running = true;
    this.#loop(performance.now());
  }

  /** Command. Stops the loop and frees the renderer. */
  stop() {
    this.running = false;
    this.renderer?.destroy();
  }

  /** Command. Forces the picture to restart from the first sample (used after loading a scene). */
  invalidate() {
    this.lastUniforms[0] = NaN;
  }

  /** Query. Wanted buffer size in pixels from the canvas box, device pixel ratio and the resolution setting. */
  #wantedSize() {
    const {resolution} = this.getSettings();
    const ratio = (window.devicePixelRatio || 1) * resolution;
    const box = this.canvas.getBoundingClientRect();
    return [Math.max(1, Math.round(box.width * ratio)), Math.max(1, Math.round(box.height * ratio))];
  }

  /** Query. Settings the shader needs, with the quality factors applied. */
  #shaderSettings() {
    const {maxSteps, shadowSteps, aoSteps, detail, stepScale, maxDist} = this.getSettings();
    return {maxSteps, shadowSteps, aoSteps, detail, stepScale, maxDist};
  }

  /** Command. One animation frame: change detection, one pass, present, probe, statistics. */
  #loop = now => {
    if (!this.running) return;
    requestAnimationFrame(this.#loop);
    if (this.paused || this.renderer.lost) return;
    const settings = this.getSettings(), scene = this.getScene();
    const [wantW, wantH] = this.#wantedSize();
    let resized = false;
    if (wantW !== this.renderer.width || wantH !== this.renderer.height) { this.renderer.setSize(wantW, wantH); resized = true; }
    const frame = now - this.lastTime;
    this.lastTime = now;

    const view = {width: wantW, height: wantH, sample: 0, settings: this.#shaderSettings(), focus: this.focus ?? undefined};
    const uniforms = packUniforms(scene, view);
    const changed = resized || uniformsDiffer(uniforms, this.lastUniforms);
    this.lastUniforms.set(uniforms);
    const target = settings.samples;
    let drew = false;

    if (changed) {
      this.moving = true; this.samples = 0;
      const targetMs = 1000 / settings.targetFps;
      this.frameMs += (Math.min(frame, targetMs * 4) - this.frameMs) * FRAME_AVERAGE;
      if (settings.adaptive) this.scale = nextScale(this.scale, this.frameMs, targetMs, Math.max(1 / wantW, 1 / wantH));
      else this.scale = 1;
      const w = Math.max(1, Math.round(wantW * this.scale)), h = Math.max(1, Math.round(wantH * this.scale));
      const fastView = {...view, width: w, height: h, fast: true};
      this.renderer.renderSample(packUniforms(scene, fastView), {width: w, height: h, accumulate: false});
      this.renderer.present(uniforms, {width: w, height: h});
      this.shown = {width: w, height: h};
      drew = true;
      if (now - this.lastProbe > PROBE_INTERVAL_MS) this.#probe(scene, wantW, wantH);
    } else if (this.samples < target) {
      this.moving = false;
      this.scale = 1;
      const sampleView = {...view, sample: this.samples, seed: this.samples + 1, fast: false};
      this.renderer.renderSample(packUniforms(scene, sampleView), {width: wantW, height: wantH, accumulate: this.samples > 0});
      this.renderer.present(uniforms, {width: wantW, height: wantH});
      this.shown = {width: wantW, height: wantH};
      this.samples++;
      drew = true;
      if (this.samples === 1) this.#probe(scene, wantW, wantH);
    }
    if (drew) this.#report(frame, wantW, wantH);
  };

  /** Command. Runs a probe pass at the screen centre and stores the result; autofocus follows it. */
  async #probe(scene, width, height) {
    this.lastProbe = performance.now();
    const view = {width, height, sample: 0, mode: 1, probe: [width / 2, height / 2], settings: this.#shaderSettings()};
    const result = await this.renderer.probe(packUniforms(scene, view));
    this.probeResult = result;
    const settings = this.getSettings();
    if (settings.autofocus && scene.n.aperture > 0 && result.hitT > 0) {
      const focus = result.hitT;  // the probe ray is the centre ray, so its length is the depth along the view axis
      if (this.focus === null || Math.abs(this.focus - focus) > focus * 1e-3) this.focus = focus;
    } else this.focus = null;
  }

  /** Command. Publishes frame statistics for the status bar. */
  #report(frame, width, height) {
    const fps = frame > 0 ? 1000 / frame : 0;
    this.stats = {
      kind: this.renderer.kind, width, height, scale: this.scale, fps: this.stats.fps ? this.stats.fps * 0.8 + fps * 0.2 : fps,
      samples: this.samples, moving: this.moving, hitT: this.probeResult.hitT, surfaceD: this.probeResult.surfaceD,
    };
    this.onStats(this.stats);
  }

  /**
   * Query. Casts a ray through a screen position and returns the hit distance along it, or -1.
   *
   * @param {object} scene - Scene to probe
   * @param {number} x - CSS pixels from the canvas left edge
   * @param {number} y - CSS pixels from the canvas top edge
   * @returns {Promise<{hitT: number, surfaceD: number}>}
   */
  async probeAt(scene, x, y) {
    const box = this.canvas.getBoundingClientRect();
    const width = this.renderer.width, height = this.renderer.height;
    const px = x / box.width * width, py = (1 - y / box.height) * height;
    const view = {width, height, sample: 0, mode: 1, probe: [px, py], settings: this.#shaderSettings()};
    return this.renderer.probe(packUniforms(scene, view));
  }
}

/**
 * Pure function. Whether two uniform buffers differ in anything that changes the picture. The sample counter,
 * seed and fast flag are not compared, so they never count as a change.
 *
 * @param {Float32Array} a - Buffer
 * @param {Float32Array} b - Buffer
 * @returns {boolean}
 *
 * @example uniformsDiffer(new Float32Array(8), new Float32Array(8)) // false
 */
export function uniformsDiffer(a, b) {
  const SAMPLE_SLOT = 5, FAST_SLOT = 33;  // slots that hold the sample counter, seed and the fast flag (layout.js)
  for (let i = 0; i < a.length; i++) {
    const slot = i >> 2;
    if (slot === SAMPLE_SLOT && (i & 3) < 2) continue;
    if (slot === FAST_SLOT && (i & 3) === 2) continue;
    if (a[i] !== b[i]) return true;
  }
  return false;
}
