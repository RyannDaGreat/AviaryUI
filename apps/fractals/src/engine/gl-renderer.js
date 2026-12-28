/**
 * WebGL2 backend. Draws one ray-marched sample per pass into a float accumulation texture (a running average),
 * and presents it tone-mapped. The same interface is implemented by gpu-renderer.js (WebGPU).
 *
 * Interface shared by both backends:
 *   kind, ready (Promise), setSize(w, h), renderSample(uniforms, {width, height, accumulate}),
 *   present(uniforms, {width, height}), probe(uniforms) -> {hitT, surfaceD}, readPixels(uniforms) -> Uint8ClampedArray, sync(), destroy()
 */
import {VERTEX_SOURCE, marchFragment, displayFragment} from "./shader-gl.js";
import {SLOT_COUNT} from "./layout.js";

const FLOAT_PIXEL_BYTES = 16;       // RGBA32F
const PROBE_FLOATS = 4;

export class GLRenderer {
  /**
   * Command. Creates the context and starts compiling the shaders. Await `ready` before drawing.
   *
   * @param {HTMLCanvasElement|OffscreenCanvas} canvas - Target canvas
   */
  constructor(canvas) {
    this.kind = "webgl2";
    this.canvas = canvas;
    this.onLost = () => {};
    const gl = canvas.getContext("webgl2", {antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "high-performance"});
    if (!gl) throw new Error("This browser has no WebGL2, so the fractals cannot be drawn.");
    this.gl = gl;
    this.#enableContext();
    this.width = 0; this.height = 0;
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); this.lost = true; this.onLost("lost"); });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.#enableContext();  // a restored context starts without its extensions and without the vertex array
      this.accum = null;      // the old textures died with the old context
      this.ready = this.#build().then(() => { this.lost = false; this.setSize(this.width, this.height); this.onLost("restored"); });
    });
    this.ready = this.#build();
  }

  /** Command. Turns on the extensions the renderer needs and makes the empty vertex array. Runs again after a context is restored (a new context has neither). */
  #enableContext() {
    const {gl} = this;
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("This graphics card cannot draw into float textures (EXT_color_buffer_float is missing).");
    this.linearFloat = Boolean(gl.getExtension("OES_texture_float_linear"));
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.empty = gl.createVertexArray();
  }

  /** Command. Compiles both programs, then makes the 1x1 probe target. Resolves when linking is done. */
  async #build() {
    const {gl} = this;
    this.march = this.#program(marchFragment(), "ray marcher");
    this.display = this.#program(displayFragment(), "display");
    if (this.parallel) {
      while (!gl.getProgramParameter(this.march.handle, this.parallel.COMPLETION_STATUS_KHR) || !gl.getProgramParameter(this.display.handle, this.parallel.COMPLETION_STATUS_KHR)) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    for (const program of [this.march, this.display]) {
      if (!gl.getProgramParameter(program.handle, gl.LINK_STATUS)) {
        throw new Error(`The ${program.label} shader failed to link:\n${gl.getProgramInfoLog(program.handle)}\n${program.logs}`);
      }
      program.U = gl.getUniformLocation(program.handle, "U");
      program.uPrev = gl.getUniformLocation(program.handle, "uPrev");
    }
    this.display.uScale = gl.getUniformLocation(this.display.handle, "uScale");
    this.display.uCanvas = gl.getUniformLocation(this.display.handle, "uCanvas");
    this.display.uTexSize = gl.getUniformLocation(this.display.handle, "uTexSize");
    this.probeTarget = this.#target(1, 1, gl.RGBA32F, gl.FLOAT);
    this.blank = this.#texture(1, 1, gl.RGBA32F, gl.FLOAT, gl.NEAREST);
  }

  /** Command. Compiles and attaches one program; the link result is checked later so compiles can overlap. */
  #program(fragmentSource, label) {
    const {gl} = this;
    const handle = gl.createProgram();
    const shaders = [];
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SOURCE], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(handle, shader);
      shaders.push(shader);
    }
    gl.linkProgram(handle);
    return {handle, label, shaders, get logs() { return shaders.map(shader => gl.getShaderInfoLog(shader)).join("\n"); }};
  }

  /** Command. Creates a texture with clamped edges and the given filter. */
  #texture(width, height, internal, type, filter) {
    const {gl} = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, gl.RGBA, type, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    return texture;
  }

  /** Command. A framebuffer with one colour texture. */
  #target(width, height, internal, type, filter = this.gl.NEAREST) {
    const {gl} = this;
    const texture = this.#texture(width, height, internal, type, filter);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("The graphics card refused a float render target.");
    return {texture, framebuffer, width, height};
  }

  /**
   * Command. Sets the size of the accumulation buffers (two float textures) and the canvas. Drops the old image.
   *
   * @param {number} width - Pixels
   * @param {number} height - Pixels
   */
  setSize(width, height) {
    const {gl} = this;
    if (this.accum) for (const target of this.accum) { gl.deleteTexture(target.texture); gl.deleteFramebuffer(target.framebuffer); }
    this.width = width; this.height = height;
    this.canvas.width = width; this.canvas.height = height;
    const filter = this.linearFloat ? gl.LINEAR : gl.NEAREST;
    this.accum = [this.#target(width, height, gl.RGBA32F, gl.FLOAT, filter), this.#target(width, height, gl.RGBA32F, gl.FLOAT, filter)];
    this.write = 0;
    this.bytes = 2 * width * height * FLOAT_PIXEL_BYTES;
  }

  /**
   * Command. Draws one sample into the write texture (reading the other one when accumulating), then swaps them.
   *
   * @param {Float32Array} uniforms - Packed uniform buffer (layout.js)
   * @param {{width: number, height: number, accumulate: boolean}} options - Pixels to draw (at most the buffer size)
   */
  renderSample(uniforms, {width, height, accumulate}) {
    const {gl} = this;
    const target = this.accum[this.write], previous = this.accum[1 - this.write];
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.march.handle);
    gl.uniform4fv(this.march.U, uniforms, 0, SLOT_COUNT * 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, accumulate ? previous.texture : this.blank);
    gl.uniform1i(this.march.uPrev, 0);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.write = 1 - this.write;
  }

  /** Command. Draws the newest accumulation, tone-mapped, to a framebuffer (null: the canvas). */
  #resolve(uniforms, width, height, targetWidth, targetHeight, framebuffer) {
    const {gl} = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, targetWidth, targetHeight);
    gl.useProgram(this.display.handle);
    gl.uniform4fv(this.display.U, uniforms, 0, SLOT_COUNT * 4);
    gl.uniform2f(this.display.uScale, width / this.width, height / this.height);
    gl.uniform2f(this.display.uCanvas, targetWidth, targetHeight);
    gl.uniform2f(this.display.uTexSize, this.width, this.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.accum[1 - this.write].texture);
    gl.uniform1i(this.display.uPrev, 0);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Command. Shows the newest accumulation on the canvas.
   *
   * @param {Float32Array} uniforms - Packed uniforms (tone settings are read from them)
   * @param {{width: number, height: number}} options - Size of the rendered part of the buffer, in pixels
   */
  present(uniforms, {width, height}) {
    this.#resolve(uniforms, width, height, this.width, this.height, null);
  }

  /**
   * Query. Casts the centre ray (or the probe pixel) and asks the surface distance at the camera.
   *
   * @param {Float32Array} uniforms - Packed uniforms with mode 1 and the probe pixel set
   * @returns {Promise<{hitT: number, surfaceD: number}>} hitT is -1 for a miss
   */
  async probe(uniforms) {
    const {gl} = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.probeTarget.framebuffer);
    gl.viewport(0, 0, 1, 1);
    gl.useProgram(this.march.handle);
    gl.uniform4fv(this.march.U, uniforms, 0, SLOT_COUNT * 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.uniform1i(this.march.uPrev, 0);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const out = new Float32Array(PROBE_FLOATS);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, out);
    return {hitT: out[0], surfaceD: out[1]};
  }

  /**
   * Query. Tone-maps the whole buffer into 8-bit RGBA and reads it back, top row first.
   *
   * @param {Float32Array} uniforms - Packed uniforms
   * @returns {Promise<Uint8ClampedArray>} width * height * 4 bytes
   */
  async readPixels(uniforms) {
    const {gl} = this, {width, height} = this;
    const target = this.#target(width, height, gl.RGBA8, gl.UNSIGNED_BYTE);
    this.#resolve(uniforms, width, height, width, height, target.framebuffer);
    const raw = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    gl.deleteTexture(target.texture); gl.deleteFramebuffer(target.framebuffer);
    const out = new Uint8ClampedArray(width * height * 4), row = width * 4;
    for (let y = 0; y < height; y++) out.set(raw.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    return out;
  }

  /** Command. Waits until the GPU has finished everything queued. Export calls it between samples so a long job is paced and can be cancelled. */
  sync() {
    this.gl.finish();
  }

  /** Command. Frees the GPU objects. */
  destroy() {
    const {gl} = this;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
