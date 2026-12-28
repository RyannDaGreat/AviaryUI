// The WebGL2 compositor (README "Engine interfaces"). A frame is built in an accumulator render target, bottom track
// first: the project background, then per visible video track the clip under the playhead:
//   1. its layer image, in layer space at output density (fitted source size × output/project scale): an uploaded
//      video/image frame, a generator scene, a title canvas or a solid colour;
//   2. its enabled effects in order, ping-ponging between pooled targets (layer space, so a vignette hugs its layer);
//   3. drawn onto the accumulator with its transform (model/geometry.js), opacity and blend mode, edges anti-aliased.
// An adjustment clip instead runs its effects over the accumulator and mixes the result in by its opacity. During a
// transition both sides are drawn as finished frame-size layers and mixed by the transition shader. Everything is
// premultiplied alpha; targets are RGBA16F when the GPU can render half floats. Programs, per-clip textures, title
// canvases and curve LUTs are cached; targets come from a pool keyed by size, so steady playback allocates nothing.

import {FULLSCREEN_VS, TargetPool, createProgram, createTexture, setTexture, setUniform} from "./gl/core.js";
import {Blurrer} from "./gl/blur.js";
import {blendIndex} from "./gl/blend.js";
import {centredLayer, uvMatrix} from "./gl/layout.js";
import {COMPOSITE_FS, COPY_FS, FILL_FS, MIX_FS, SCOPE_FS, MAX_SCOPE_TAPS, effectShaderSource, transitionShaderSource} from "./gl/shaders.js";
import {EFFECTS, curvesLutData} from "./effects.js";
import {TRANSITIONS, transitionParams} from "./transitions.js";
import {GENERATORS, generatorDefaults, generatorShaderSource} from "./generators.js";
import {drawTitle} from "./titles.js";
import {compositeOrder, clipAt, previousAdjacent, sourceTime} from "../model/project.js";
import {layerTransform} from "../model/geometry.js";
import {valueAt, easeAt} from "../model/anim.js";

export {BLEND_MODES} from "./gl/blend.js";
export {curveLut} from "./effects.js";

const LUT_SIZE = 256;  // curve LUT entries: one per 8-bit level, linearly filtered between them
const SIGMA_PER_RADIUS = 0.5;  // blur "radius" params are about two sigmas: the visible extent of a gaussian
const FIRST_LUT_UNIT = 2;  // texture units of an effect pass: 0 uSrc, 1 uBlurred, then one per curves param
const INVISIBLE_SIGMA = 0.1;  // output pixels: a narrower gaussian changes no 8-bit value, so its passes are skipped
const CONTEXT_OPTIONS = {
  alpha: false,                 // the frame is opaque (the project background is under everything)
  premultipliedAlpha: true,
  preserveDrawingBuffer: true,  // the canvas is read after rendering: export (CanvasSource), thumbnails, captureStream
  antialias: false, depth: false, stencil: false,  // full-frame passes only; layer edges are anti-aliased in the shader
};

/**
 * Pure function. The value a param uniform receives: bools 0/1, selects their option index, "px" numbers scaled from
 * project pixels to output pixels, colours and wheels as they are.
 *
 * @param {{kind: string, unit?: string, options?: Array<{value: *}>}} param - paramSpec
 * @param {*} value - The param's (already animated) value
 * @param {number} pixelScale - Output pixels per project pixel
 * @returns {number|number[]}
 *
 * @example uniformValue({kind: "number", unit: "px"}, 12, 0.5) // 6
 * @example uniformValue({kind: "select", options: [{value: "left"}, {value: "up"}]}, "up", 1) // 1
 * @example uniformValue({kind: "bool"}, true, 1) // 1
 */
export function uniformValue(param, value, pixelScale) {
  if (param.kind === "bool") return value ? 1 : 0;
  if (param.kind === "select") {
    const index = param.options.findIndex(option => option.value === value);
    if (index < 0) throw new Error(`"${value}" is not an option of ${param.key}`);
    return index;
  }
  if (param.kind === "color" || param.kind === "wheel") return value;
  return param.unit === "px" ? value * pixelScale : value;
}

/**
 * Pure function. The pixel size of a layer's image at output density.
 *
 * @param {{width: number, height: number}} layer - model/geometry.js layerTransform (fitted size in project pixels)
 * @param {number} pixelScale - Output pixels per project pixel
 * @returns {[number, number]}
 *
 * @example layerPixelSize({width: 1920, height: 1080}, 0.5) // [960, 540]
 * @example layerPixelSize({width: 1080, height: 1080}, 0.25) // [270, 270]
 */
export const layerPixelSize = (layer, pixelScale) => [Math.max(1, Math.round(layer.width * pixelScale)), Math.max(1, Math.round(layer.height * pixelScale))];

/**
 * Pure function. Whether a clip is inside its head transition at timeline second t, and how far.
 *
 * @param {object} project
 * @param {object} clip
 * @param {number} t
 * @returns {{u: number, p: number, from: object|null}|null} u linear progress, p eased, from the outgoing clip
 *
 * @example transitionState({clips: {}}, {id: "b", trackId: "v", start: 2, transition: {type: "wipe", duration: 1, ease: "linear"}}, 2.25) // {u: 0.25, p: ≈0.25, from: null}
 * @example transitionState({clips: {}}, {start: 2, transition: {type: "wipe", duration: 1}}, 3.5) // null
 */
export function transitionState(project, clip, t) {
  const transition = clip.transition;
  if (!transition || !(transition.duration > 0)) return null;
  const u = (t - clip.start) / transition.duration;
  if (u < 0 || u >= 1) return null;
  return {u, p: easeAt(transition.ease ?? "linear", u), from: previousAdjacent(project, clip) ?? null};
}

/**
 * Pure function. The pixel size of a TexImageSource (video, image, bitmap, canvas, VideoFrame).
 *
 * @param {object} source
 * @returns {[number, number]}
 *
 * @example sourcePixelSize({videoWidth: 1280, videoHeight: 720, width: 0, height: 0}) // [1280, 720]
 * @example sourcePixelSize({width: 800, height: 600}) // [800, 600]
 */
export function sourcePixelSize(source) {
  const width = source.videoWidth || source.displayWidth || source.naturalWidth || source.width;
  const height = source.videoHeight || source.displayHeight || source.naturalHeight || source.height;
  return [width, height];
}

/** Query. True for sources whose pixels never change (uploaded once, mipmapped). */
const isStill = source => (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap)
  || (typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement);

export class Compositor {
  /** @param {HTMLCanvasElement|OffscreenCanvas} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.lost = false;
    this.warned = new Set();
    this.onLost = event => {
      event.preventDefault();  // tells the browser we want the context back
      this.lost = true;
      console.error("Compositor: the WebGL context was lost (GPU reset or too many contexts); waiting for the browser to restore it");
    };
    this.onRestored = () => { this.lost = false; this.init(); };
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
    this.gl = canvas.getContext("webgl2", CONTEXT_OPTIONS);
    if (!this.gl) throw new Error("WebGL2 is not available in this browser: the compositor needs it to draw video");
    this.init();
  }

  /** Command. Creates every GPU resource (first use, and again after a lost context is restored). */
  init() {
    const gl = this.gl;
    this.float = Boolean(gl.getExtension("EXT_color_buffer_float"));
    this.pool = new TargetPool(gl, this.float);
    this.blurrer = new Blurrer(gl, this.pool);
    this.programs = new Map();  // key -> program, or the Error that building it threw
    this.core = {
      composite: createProgram(gl, FULLSCREEN_VS, COMPOSITE_FS, "composite"),
      copy: createProgram(gl, FULLSCREEN_VS, COPY_FS, "copy"),
      fill: createProgram(gl, FULLSCREEN_VS, FILL_FS, "fill"),
      mix: createProgram(gl, FULLSCREEN_VS, MIX_FS, "mix"),
      scope: createProgram(gl, FULLSCREEN_VS, SCOPE_FS, "scope"),
    };
    this.blank = createTexture(gl);  // 1x1 transparent: bound to samplers a pass does not use (no stale feedback loops)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.sources = new Map();  // clip id -> {texture, source, width, height}: uploaded video/image frames
    this.titles = new Map();  // clip id -> {canvas, ctx, texture, key}
    this.luts = new Map();  // curves JSON -> {texture, used}
    this.frame = null;  // the last finished accumulator (readScope)
    this.scopeTarget = null;
    this.matrix = new Float32Array(9);
    this.identity = new Float32Array(9);
    gl.disable(gl.BLEND);
  }

  /**
   * Command. Sets the output size in pixels; frees the render targets of the old size.
   *
   * @param {number} width
   * @param {number} height
   */
  setSize(width, height) {
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    if (this.lost) return;
    this.pool.clear();
    this.frame = null;
  }

  /**
   * Command. Draws timeline second t of the project onto the canvas.
   *
   * @param {object} project
   * @param {number} t
   * @param {{frameFor: (clip: object, media: object, sourceTime: number) => (TexImageSource|null)}} sources
   */
  render(project, t, {frameFor}) {
    if (this.lost) throw new Error("The GPU context was lost; the picture returns when the browser restores it");
    const gl = this.gl, width = this.canvas.width, height = this.canvas.height;
    this.f = {project, t, frameFor, width, height, k: width / project.width};
    for (const lut of this.luts.values()) lut.used = false;
    let acc = this.pool.acquire(width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, acc.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.clearColor(project.background[0], project.background[1], project.background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const track of compositeOrder(project)) {
      const clip = clipAt(project, track.id, t);
      if (clip) acc = this.drawClip(acc, clip);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    const copy = this.core.copy;
    gl.useProgram(copy);
    setTexture(gl, copy, "uSrc", acc.texture, 0);
    setUniform(gl, copy, "uFlip", 0);
    setUniform(gl, copy, "uDither", this.float ? 1 : 0);
    setUniform(gl, copy, "uOpaque", 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (this.frame) this.pool.release(this.frame);
    this.frame = acc;
    this.prune(project);
  }

  /**
   * Command. A small RGBA readback of the last frame (box-filtered, rows top first), for the scopes.
   *
   * @param {number} width
   * @param {number} height
   * @returns {Uint8Array|null} width * height * 4 bytes, or null before the first frame
   */
  readScope(width, height) {
    if (!this.frame || this.lost) return null;
    const gl = this.gl;
    if (!this.scopeTarget || this.scopeTarget.width !== width || this.scopeTarget.height !== height) {
      this.freeScopeTarget();
      const texture = createTexture(gl);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      this.scopeTarget = {texture, framebuffer, width, height};
    }
    const program = this.core.scope, frame = this.frame;
    this.bind(this.scopeTarget, program);
    setTexture(gl, program, "uSrc", frame.texture, 0);
    setUniform(gl, program, "uOutSize", [width, height]);
    setUniform(gl, program, "uTaps", Math.min(MAX_SCOPE_TAPS, Math.ceil(Math.max(frame.width / width, frame.height / height))));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const out = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out;
  }

  /** Command. Frees every GPU resource and the context itself (browsers cap live WebGL contexts at about 16). */
  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    const gl = this.gl;
    if (!this.lost) {
      this.pool.clear();
      this.blurrer.dispose();
      for (const program of [...Object.values(this.core), ...this.programs.values()]) if (!(program instanceof Error)) gl.deleteProgram(program);
      for (const entry of [...this.sources.values(), ...this.titles.values(), ...this.luts.values()]) gl.deleteTexture(entry.texture);
      gl.deleteTexture(this.blank);
      this.freeScopeTarget();
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.frame = null;
  }

  // ---- Frame building ---------------------------------------------------------------------------------------------

  /**
   * Command. Draws one clip onto the accumulator.
   *
   * @param {object} acc - Accumulator target (released here when replaced)
   * @param {object} clip
   * @returns {object} The new accumulator target
   */
  drawClip(acc, clip) {
    const {project, t} = this.f;
    let state = transitionState(project, clip, t);
    const spec = state && TRANSITIONS.find(entry => entry.type === clip.transition.type);
    if (state && !spec) {
      this.warnOnce(`transition:${clip.transition.type}`, `Unknown transition "${clip.transition.type}" on clip "${clip.name}": cut instead`);
      state = null;
    }
    if (clip.kind === "adjustment") {
      const to = this.adjusted(acc, clip);
      if (!state) return this.replace(acc, to);
      const from = state.from?.kind === "adjustment" ? this.adjusted(acc, state.from) : this.view(acc);
      return this.replace(acc, this.transition(spec, clip, state.p, from, to));
    }
    if (!state) {
      const local = t - clip.start;
      const image = this.layerImage(clip, local);
      if (!image) return acc;
      const next = this.pool.acquire(acc.width, acc.height);
      this.composite(next, acc.texture, image, image.layer, valueAt(clip.opacity, local), blendIndex(clip.blend));
      this.release(image);
      this.pool.release(acc);
      return next;
    }
    const from = state.from && state.from.kind !== "adjustment" ? this.frameImage(state.from) : this.emptyFrame();
    const mixed = this.transition(spec, clip, state.p, from, this.frameImage(clip));
    const next = this.pool.acquire(acc.width, acc.height);
    this.composite(next, acc.texture, mixed, centredLayer(project.width, project.height), 1, blendIndex(clip.blend));
    this.release(mixed);
    this.pool.release(acc);
    return next;
  }

  /**
   * Command. A clip's layer image with its effects applied, in layer space; null when there is nothing to draw.
   *
   * @param {object} clip
   * @param {number} local - Seconds from the clip's start
   * @returns {object|null} Image: {texture|color, width, height, texWidth, texHeight, flip, target, owned, layer}
   */
  layerImage(clip, local) {
    const {project} = this.f;
    const media = clip.kind === "media" ? project.media[clip.mediaId] : null;
    if (clip.kind === "media" && !media) {
      this.warnOnce(`media:${clip.id}`, `Clip "${clip.name}" uses media "${clip.mediaId}", which is not in the project: not drawn`);
      return null;
    }
    const layer = layerTransform(project, clip, media ?? null, local);
    const [width, height] = layerPixelSize(layer, this.f.k);
    let image = this.sourceImage(clip, media, local, width, height);
    if (!image) return null;
    const effects = (clip.effects ?? []).filter(effect => effect.enabled);
    if (effects.length && image.color) image = this.fill(image.color, width, height);
    for (const effect of effects) image = this.applyEffect(image, effect, local);
    image.layer = layer;
    return image;
  }

  /**
   * Command. The raw picture of a clip at layer size (before effects), or null.
   *
   * @param {object} clip
   * @param {object|null} media
   * @param {number} local
   * @param {number} width - Layer pixels
   * @param {number} height
   * @returns {object|null} Image
   */
  sourceImage(clip, media, local, width, height) {
    if (clip.kind === "solid") {
      const [r, g, b] = valueAt(clip.solid.color, local);
      return {color: [r, g, b, 1], width, height, owned: false};
    }
    if (clip.kind === "title") return this.titleImage(clip, local, width, height);
    if (media.kind === "generator") return this.generatorImage(clip, media, width, height);
    if (media.kind !== "video" && media.kind !== "image") return null;  // sound on a video track has no picture
    const source = this.f.frameFor(clip, media, sourceTime(clip, this.f.t));
    if (!source) return null;  // not decoded yet: media.js bumps its version when it is, and the viewer redraws
    const entry = this.upload(clip.id, source);
    return {texture: entry.texture, width, height, texWidth: entry.width, texHeight: entry.height, flip: true, owned: false};
  }

  /**
   * Command. Uploads a video/image frame to the clip's texture (stills only once; they get mipmaps for small layers).
   *
   * @param {string} clipId
   * @param {TexImageSource} source
   * @returns {{texture: WebGLTexture, width: number, height: number}}
   */
  upload(clipId, source) {
    const gl = this.gl;
    let entry = this.sources.get(clipId);
    if (!entry) { entry = {texture: createTexture(gl), source: null, width: 1, height: 1}; this.sources.set(clipId, entry); }
    const still = isStill(source);
    if (still && entry.source === source) return entry;
    gl.bindTexture(gl.TEXTURE_2D, entry.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (still) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, still ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    [entry.width, entry.height] = sourcePixelSize(source);
    entry.source = still ? source : null;  // moving sources (video, canvases) re-upload every frame
    return entry;
  }

  /**
   * Command. Renders a generator scene at layer size into a pooled target.
   *
   * @param {object} clip
   * @param {object} media - kind "generator"
   * @param {number} width
   * @param {number} height
   * @returns {object|null} Image
   */
  generatorImage(clip, media, width, height) {
    const id = media.source.generator;
    const spec = GENERATORS.find(entry => entry.id === id);
    if (!spec) {
      this.warnOnce(`generator:${id}`, `Clip "${clip.name}" uses generator "${id}", which does not exist: not drawn`);
      return null;
    }
    const program = this.program(`generator:${id}`, () => createProgram(this.gl, FULLSCREEN_VS, generatorShaderSource(spec), `generator ${id}`));
    if (!program) return null;
    const gl = this.gl, target = this.pool.acquire(width, height);
    this.bind(target, program);
    setUniform(gl, program, "uTime", sourceTime(clip, this.f.t));
    setUniform(gl, program, "uResolution", [width, height]);
    setUniform(gl, program, "uSeed", media.source.seed ?? 0);
    const values = {...generatorDefaults(spec), ...media.source.params};
    for (const param of spec.params) setUniform(gl, program, `u_${param.key}`, uniformValue(param, values[param.key], 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return {texture: target.texture, width, height, texWidth: width, texHeight: height, flip: false, target, owned: true};
  }

  /**
   * Command. The clip's title drawn with Canvas 2D at layer size, re-drawn only when its frame or content changes.
   *
   * @param {object} clip
   * @param {number} local
   * @param {number} width
   * @param {number} height
   * @returns {object} Image
   */
  titleImage(clip, local, width, height) {
    const gl = this.gl;
    let entry = this.titles.get(clip.id);
    if (!entry || entry.canvas.width !== width || entry.canvas.height !== height) {
      if (entry) gl.deleteTexture(entry.texture);
      const canvas = new OffscreenCanvas(width, height);
      entry = {canvas, ctx: canvas.getContext("2d"), texture: createTexture(gl), key: null};
      this.titles.set(clip.id, entry);
    }
    const fps = this.f.project.fps, frameTime = Math.round(local * fps) / fps;  // titles animate at the project rate
    const key = `${frameTime}|${clip.duration}|${globalThis.document?.fonts?.status}|${JSON.stringify(clip.title)}`;  // fonts finishing loading redraw
    if (entry.key !== key) {
      entry.ctx.clearRect(0, 0, width, height);
      drawTitle(entry.ctx, clip.title, frameTime, clip.duration, width, height);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, entry.canvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      entry.key = key;
    }
    return {texture: entry.texture, width, height, texWidth: width, texHeight: height, flip: true, owned: false};
  }

  /**
   * Command. An adjustment clip's result: its effects over the accumulator, mixed in by its opacity.
   *
   * @param {object} acc - Accumulator target (not released)
   * @param {object} clip - kind "adjustment"
   * @returns {object} Image (owned frame-size target)
   */
  adjusted(acc, clip) {
    const local = this.f.t - clip.start;
    let image = this.view(acc);
    for (const effect of (clip.effects ?? []).filter(entry => entry.enabled)) image = this.applyEffect(image, effect, local);
    const gl = this.gl, program = this.core.mix, target = this.pool.acquire(acc.width, acc.height);
    this.bind(target, program);
    setTexture(gl, program, "uA", acc.texture, 0);
    setTexture(gl, program, "uB", image.texture, 1);
    setUniform(gl, program, "uAmount", valueAt(clip.opacity, local));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.release(image);
    return this.own(target);
  }

  /**
   * Command. A clip drawn as a finished frame-size layer (transform and opacity applied, transparent around it).
   *
   * @param {object} clip
   * @returns {object} Image (owned)
   */
  frameImage(clip) {
    const local = this.f.t - clip.start;  // the outgoing clip keeps playing past its end
    const image = this.layerImage(clip, local);
    if (!image) return this.emptyFrame();
    const target = this.pool.acquire(this.f.width, this.f.height);
    this.composite(target, null, image, image.layer, valueAt(clip.opacity, local), 0);
    this.release(image);
    return this.own(target);
  }

  /**
   * Command. A cleared, transparent frame-size target.
   *
   * @returns {object} Image (owned)
   */
  emptyFrame() {
    const gl = this.gl, target = this.pool.acquire(this.f.width, this.f.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return this.own(target);
  }

  /**
   * Command. Mixes two frame-size images with a transition shader (each side blurred first if the spec asks).
   *
   * @param {object} spec - TRANSITIONS entry
   * @param {object} clip - The incoming clip (holds clip.transition)
   * @param {number} p - Eased progress
   * @param {object} from - Image (released here)
   * @param {object} to - Image (released here)
   * @returns {object} Image (owned)
   */
  transition(spec, clip, p, from, to) {
    const gl = this.gl, k = this.f.k, params = transitionParams(clip.transition);
    if (spec.blurRadii) {
      const [fromRadius, toRadius] = spec.blurRadii(p, params);
      from = this.blurred(from, fromRadius * k * SIGMA_PER_RADIUS);
      to = this.blurred(to, toRadius * k * SIGMA_PER_RADIUS);
    }
    const program = this.program(`transition:${spec.type}`, () => createProgram(gl, FULLSCREEN_VS, transitionShaderSource(spec), `transition ${spec.type}`));
    if (!program) { this.release(from); return to; }
    const target = this.pool.acquire(this.f.width, this.f.height);
    this.bind(target, program);
    setTexture(gl, program, "uFrom", from.texture, 0);
    setTexture(gl, program, "uTo", to.texture, 1);
    setUniform(gl, program, "uResolution", [target.width, target.height]);
    setUniform(gl, program, "uPx", k);
    setUniform(gl, program, "uTime", this.f.t);
    setUniform(gl, program, "uProgress", p);
    for (const param of spec.params) setUniform(gl, program, `u_${param.key}`, uniformValue(param, params[param.key], k));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.release(from);
    this.release(to);
    return this.own(target);
  }

  // ---- Effects ----------------------------------------------------------------------------------------------------

  /**
   * Command. Runs one effect over an image.
   *
   * @param {object} image - Released here when owned
   * @param {{type: string, params: object}} effect
   * @param {number} local - Seconds from the clip's start (animated params, uTime)
   * @returns {object} The new image (same size)
   */
  applyEffect(image, effect, local) {
    const spec = EFFECTS.find(entry => entry.type === effect.type);
    if (!spec) {
      this.warnOnce(`effect:${effect.type}`, `Unknown effect "${effect.type}": skipped`);
      return image;
    }
    const value = key => valueAt(effect.params[key] ?? spec.params.find(param => param.key === key).default, local);
    if (spec.pipeline === "blur") return this.blurred(image, value("radius") * this.f.k * SIGMA_PER_RADIUS);
    if (spec.pipeline === "glow") {
      const highlights = this.effectPass(spec, effect, image, local, false, null);
      if (!highlights) return image;
      const glow = this.blurred(highlights, value("radius") * this.f.k * SIGMA_PER_RADIUS);
      const combined = this.effectPass(spec, effect, image, local, true, glow.texture);
      this.release(glow);
      if (!combined) return image;
      this.release(image);
      return combined;
    }
    const result = this.effectPass(spec, effect, image, local, false, null);
    if (!result) return image;
    this.release(image);
    return result;
  }

  /**
   * Command. One full-frame pass of an effect's shader over an image (the image is not released).
   *
   * @param {object} spec - EFFECTS entry
   * @param {object} effect
   * @param {object} image
   * @param {number} local
   * @param {boolean} combine - Run combineGlsl (glow's second pass) instead of glsl
   * @param {WebGLTexture|null} blurred - uBlurred for combine
   * @returns {object|null} Image (owned), null when the shader failed to build (reported once)
   */
  effectPass(spec, effect, image, local, combine, blurred) {
    const key = `effect:${spec.type}${combine ? ":combine" : ""}`;
    const gl = this.gl, k = this.f.k;
    const program = this.program(key, () => createProgram(gl, FULLSCREEN_VS, effectShaderSource(spec, combine), `effect ${spec.type}${combine ? " combine" : ""}`));
    if (!program) return null;
    // LUTs first: creating one binds it to the active unit, which must not clobber uSrc once that is bound
    const luts = spec.params.filter(param => param.kind === "curves").map(param => this.curvesTexture(effect.params[param.key] ?? param.default));
    const target = this.pool.acquire(image.width, image.height);
    this.bind(target, program);
    setTexture(gl, program, "uSrc", image.texture, 0);
    if (combine) setTexture(gl, program, "uBlurred", blurred, 1);
    setUniform(gl, program, "uFlipSrc", image.flip ? 1 : 0);
    setUniform(gl, program, "uResolution", [image.width, image.height]);
    setUniform(gl, program, "uPx", k);
    setUniform(gl, program, "uTime", local);
    let lut = 0;
    for (const param of spec.params) {
      const raw = effect.params[param.key] ?? param.default;
      if (param.kind === "curves") { setTexture(gl, program, `u_${param.key}`, luts[lut], FIRST_LUT_UNIT + lut); lut++; }
      else setUniform(gl, program, `u_${param.key}`, uniformValue(param, valueAt(raw, local), k));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.own(target);
  }

  /**
   * Command. An image blurred by a gaussian (output-pixel sigma); the input is released.
   *
   * @param {object} image
   * @param {number} sigma
   * @returns {object} Image
   */
  blurred(image, sigma) {
    if (!(sigma > INVISIBLE_SIGMA)) return image;
    image = this.materialize(image);
    const target = this.blurrer.blur(image.texture, image.width, image.height, sigma);
    this.release(image);
    return this.own(target);
  }

  /**
   * Command. A curves LUT texture (cached by content).
   *
   * @param {{master: number[][], r: number[][], g: number[][], b: number[][]}} curves
   * @returns {WebGLTexture}
   */
  curvesTexture(curves) {
    const key = JSON.stringify(curves);
    let entry = this.luts.get(key);
    if (!entry) {
      const gl = this.gl, texture = createTexture(gl);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, LUT_SIZE, 1, 0, gl.RGBA, gl.FLOAT, curvesLutData(curves, LUT_SIZE));
      entry = {texture, used: true};
      this.luts.set(key, entry);
    }
    entry.used = true;
    return entry.texture;
  }

  // ---- Plumbing ---------------------------------------------------------------------------------------------------

  /**
   * Command. Draws an image onto a target with a layer transform, opacity and blend mode.
   *
   * @param {object} target - Pool target (output size)
   * @param {WebGLTexture|null} backdrop - What lies below (null: transparent)
   * @param {object} image
   * @param {object} layer - Resolved layer (geometry.js layerTransform)
   * @param {number} opacity
   * @param {number} mode - BLEND_MODES index
   */
  composite(target, backdrop, image, layer, opacity, mode) {
    const gl = this.gl, program = this.core.composite;
    this.bind(target, program);
    setTexture(gl, program, "uBackdrop", backdrop ?? this.blank, 0);
    setTexture(gl, program, "uLayer", image.texture ?? this.blank, 1);
    setUniform(gl, program, "uHasBackdrop", backdrop ? 1 : 0);
    setUniform(gl, program, "uUseColor", image.color ? 1 : 0);
    if (image.color) setUniform(gl, program, "uColor", image.color);
    setUniform(gl, program, "uLayerSize", [image.texWidth ?? 1, image.texHeight ?? 1]);
    setUniform(gl, program, "uMatrix", uvMatrix(this.matrix, layer, this.f.project.width, target.width, target.height, Boolean(image.flip)));
    setUniform(gl, program, "uOpacity", opacity);
    setUniform(gl, program, "uMode", mode);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Command. A solid colour as an owned image (for solids that carry effects).
   *
   * @param {number[]} color - Premultiplied RGBA
   * @param {number} width
   * @param {number} height
   * @returns {object} Image
   */
  fill(color, width, height) {
    const gl = this.gl, program = this.core.fill, target = this.pool.acquire(width, height);
    this.bind(target, program);
    setUniform(gl, program, "uColor", color);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.own(target);
  }

  /**
   * Command. The image as an upright pool target of its own size (blur needs one); the input is released.
   *
   * @param {object} image
   * @returns {object} Image
   */
  materialize(image) {
    if (image.target && !image.flip) return image;
    const gl = this.gl, program = this.core.copy, target = this.pool.acquire(image.width, image.height);
    this.bind(target, program);
    setTexture(gl, program, "uSrc", image.texture, 0);
    setUniform(gl, program, "uFlip", image.flip ? 1 : 0);
    setUniform(gl, program, "uDither", 0);
    setUniform(gl, program, "uOpaque", 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.release(image);
    return this.own(target);
  }

  /**
   * Command. Replaces the accumulator by a frame-size image.
   *
   * @param {object} acc - Released
   * @param {object} image - Owned frame-size image
   * @returns {object} The new accumulator target
   */
  replace(acc, image) {
    this.pool.release(acc);
    return image.target;
  }

  /**
   * Pure function. An owned image of a pool target.
   *
   * @param {object} target
   * @returns {object} Image
   *
   * @example compositor.own({texture, width: 960, height: 540}).owned // true
   */
  own(target) {
    return {texture: target.texture, width: target.width, height: target.height, texWidth: target.width, texHeight: target.height, flip: false, target, owned: true};
  }

  /**
   * Pure function. A borrowed (not owned) image of a pool target: effects read it but never release it.
   *
   * @param {object} target
   * @returns {object} Image
   *
   * @example compositor.view(acc).owned // false
   */
  view(target) {
    return {...this.own(target), owned: false};
  }

  /** Command. Gives an owned image's target back to the pool. */
  release(image) {
    if (image.owned) this.pool.release(image.target);
  }

  /** Command. Binds a target (framebuffer + viewport) and a program. */
  bind(target, program) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(program);
  }

  /**
   * Command. A cached program; a program that fails to build is reported once (console.error) and returns null
   * thereafter, so one broken shader blanks one layer or effect instead of every frame.
   *
   * @param {string} key
   * @param {() => WebGLProgram} build
   * @returns {WebGLProgram|null}
   */
  program(key, build) {
    let program = this.programs.get(key);
    if (program === undefined) {
      try {
        program = build();
      } catch (error) {
        console.error(error);
        program = error;
      }
      this.programs.set(key, program);
    }
    return program instanceof Error ? null : program;
  }

  /** Command. Logs a recoverable problem once per key (console.warn). */
  warnOnce(key, message) {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(`Compositor: ${message}`);
  }

  /** Command. Frees textures of clips no longer in the project and LUTs unused this frame. */
  prune(project) {
    const gl = this.gl;
    for (const cache of [this.sources, this.titles]) {
      for (const [clipId, entry] of cache) if (!project.clips[clipId]) { gl.deleteTexture(entry.texture); cache.delete(clipId); }
    }
    for (const [key, entry] of this.luts) if (!entry.used) { gl.deleteTexture(entry.texture); this.luts.delete(key); }
  }

  /** Command. Deletes the scope readback target. */
  freeScopeTarget() {
    if (!this.scopeTarget) return;
    this.gl.deleteTexture(this.scopeTarget.texture);
    this.gl.deleteFramebuffer(this.scopeTarget.framebuffer);
    this.scopeTarget = null;
  }
}
