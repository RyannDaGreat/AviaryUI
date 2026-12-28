// One WebGL2 context for the whole app: programs, textures, render targets and a full-screen quad.
// Texture rows run top-down (row 0 = document row 0 = t near 0). Render targets use the same convention, so a fragment
// at gl_FragCoord (x + 0.5, y + 0.5) of a target is document pixel (x, y); only the screen pass flips.

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** Header for every fragment program: precision and the output. */
export const FRAGMENT_HEADER = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 outColor;
`;

/**
 * Pure function. Group render-target textures by size and format, so a pool can reuse them.
 *
 * @example poolKey(800, 600, "half") // "800x600:half"
 */
export function poolKey(width, height, format) {
  return `${width}x${height}:${format}`;
}

export class Gpu {
  /**
   * Command. Make a WebGL2 context on the canvas. Throws when WebGL2 is unavailable.
   *
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true});
    if (!gl) throw new Error("This browser has no WebGL2, which Penguin Photo needs for compositing.");
    this.gl = gl;
    this.canvas = canvas;
    this.maxSide = gl.getParameter(gl.MAX_TEXTURE_SIZE);  // a texture, and so a document, cannot be larger than this on a side
    // Half-float targets keep 8-bit layers from banding as they stack; fall back to 8-bit where the GPU cannot render to them.
    this.halfFloat = Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    gl.getExtension("OES_texture_float_linear");
    this.programs = new Map();
    this.pool = new Map();
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
  }

  /**
   * Command. Compile (once) and return the program for a fragment source. Throws with the compiler log on error.
   *
   * @param {string} fragment - Fragment source without the header
   * @returns {{program: WebGLProgram, uniforms: Map<string, WebGLUniformLocation>, samplers: Map<string, number>}}
   */
  program(fragment) {
    const cached = this.programs.get(fragment);
    if (cached) return cached;
    const gl = this.gl;
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const numbered = source.split("\n").map((line, i) => `${i + 1}: ${line}`).join("\n");
        throw new Error(`Shader compile failed: ${gl.getShaderInfoLog(shader)}\n${numbered}`);
      }
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT_HEADER + fragment));
    gl.bindAttribLocation(program, 0, "aPos");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Shader link failed: ${gl.getProgramInfoLog(program)}`);
    const uniforms = new Map(), samplers = new Map();
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      const name = info.name.replace(/\[0\]$/, "");
      uniforms.set(name, gl.getUniformLocation(program, info.name));
      if (info.type === gl.SAMPLER_2D) samplers.set(name, samplers.size);
    }
    const entry = {program, uniforms, samplers};
    this.programs.set(fragment, entry);
    return entry;
  }

  /**
   * Command. Make an empty texture.
   *
   * @param {number} width
   * @param {number} height
   * @param {"rgba8"|"half"|"r8"} format - half: RGBA16F (render target), r8: one channel (masks)
   * @returns {{tex: WebGLTexture, width: number, height: number, format: string}}
   */
  createTexture(width, height, format = "rgba8") {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const half = format === "half" && this.halfFloat;
    const [internal, fmt, type] = format === "r8" ? [gl.R8, gl.RED, gl.UNSIGNED_BYTE] : half ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, fmt, type, null);
    this.sampling(tex, "linear");
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return {tex, width, height, format: half ? "half" : format === "r8" ? "r8" : "rgba8"};
  }

  /**
   * Command. Set a texture's filter: "linear", "nearest", "mipmap" (builds the mip chain) or "mipmap-built" (uses the
   * chain built earlier).
   */
  sampling(tex, mode) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (mode === "mipmap") gl.generateMipmap(gl.TEXTURE_2D);
    const mipped = mode === "mipmap" || mode === "mipmap-built";
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mode === "nearest" ? gl.NEAREST : mipped ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mode === "nearest" ? gl.NEAREST : gl.LINEAR);
  }

  /** Command. Free a texture (and its framebuffer, if it was a target). */
  deleteTexture(texture) {
    if (texture.fbo) this.gl.deleteFramebuffer(texture.fbo);
    this.gl.deleteTexture(texture.tex);
  }

  /**
   * Command. A render target from the pool (cleared to transparent unless keep). Give it back with release().
   *
   * @param {number} width
   * @param {number} height
   * @param {"half"|"rgba8"} [format]
   */
  acquire(width, height, format = "half", keep = false) {
    const key = poolKey(width, height, format);
    const free = this.pool.get(key) ?? [];
    const target = free.pop() ?? this.target(width, height, format);
    target.key = key;
    this.sampling(target.tex, "linear");  // a pooled target may still carry the screen pass's mip filter
    if (!keep) this.clear(target);
    return target;
  }

  /** Command. Return a pooled target. */
  release(target) {
    if (!target) return;
    const free = this.pool.get(target.key) ?? [];
    free.push(target);
    this.pool.set(target.key, free);
  }

  /** Command. Free every pooled target whose size differs from the ones in use (after a document closes or resizes). */
  trimPool() {
    for (const list of this.pool.values()) for (const target of list) this.deleteTexture(target);
    this.pool.clear();
  }

  /** Command. A texture with its own framebuffer. */
  target(width, height, format = "half") {
    const gl = this.gl;
    const texture = this.createTexture(width, height, format);
    texture.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, texture.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture.tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Render target incomplete (${status}) at ${width}x${height} ${format}`);
    return texture;
  }

  /** Command. Clear a target (or the screen when null) to a colour. */
  clear(target, rgba = [0, 0, 0, 0]) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.width : gl.drawingBufferWidth, target ? target.height : gl.drawingBufferHeight);
    gl.clearColor(...rgba);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /**
   * Command. Run a fragment program over a whole target (or the screen when target is null).
   * Uniform values: number → float, boolean → int, int via {int: n}, ivecN via {ints: [x, y]}, arrays of 2–4 → vecN, 9 → mat3, 16 → mat4,
   * {tex} (a texture record) or a WebGLTexture → sampler, a Float32Array of any other length → float array.
   *
   * @param {string} fragment - Fragment source without the header
   * @param {object|null} target - Render target from acquire()/target(), or null for the screen
   * @param {object} uniforms
   */
  draw(fragment, target, uniforms = {}) {
    const gl = this.gl;
    const {program, uniforms: locations, samplers} = this.program(fragment);
    gl.useProgram(program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.width : gl.drawingBufferWidth, target ? target.height : gl.drawingBufferHeight);
    for (const [name, value] of Object.entries(uniforms)) {
      const location = locations.get(name);
      if (location === undefined) continue;  // the compiler removed an unused uniform
      if (samplers.has(name)) {
        const unit = samplers.get(name);
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value?.tex ?? value);
        gl.uniform1i(location, unit);
      } else if (typeof value === "number") gl.uniform1f(location, value);
      else if (typeof value === "boolean") gl.uniform1i(location, value ? 1 : 0);
      else if (value?.int !== undefined) gl.uniform1i(location, value.int);
      else if (value?.ints) gl[`uniform${value.ints.length}iv`](location, value.ints);
      else if (value.length === 2) gl.uniform2fv(location, value);
      else if (value.length === 3) gl.uniform3fv(location, value);
      else if (value.length === 4) gl.uniform4fv(location, value);
      else if (value.length === 9) gl.uniformMatrix3fv(location, false, value);
      else if (value.length === 16) gl.uniformMatrix4fv(location, false, value);
      else if (value instanceof Float32Array) gl.uniform1fv(location, value);  // any other length: a float array uniform
      else throw new Error(`Uniform ${name}: unsupported value ${value}`);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /**
   * Query. Read an RGBA8 target back as straight-alpha pixels (row 0 = top).
   *
   * @param {object} target - An "rgba8" render target
   * @param {{x:number,y:number,w:number,h:number}} [rect] - Area in target pixels; default the whole target
   * @returns {ImageData}
   */
  read(target, rect = {x: 0, y: 0, w: target.width, h: target.height}) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    const pixels = new Uint8ClampedArray(rect.w * rect.h * 4);
    gl.readPixels(rect.x, rect.y, rect.w, rect.h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return new ImageData(pixels, rect.w, rect.h);
  }
}
