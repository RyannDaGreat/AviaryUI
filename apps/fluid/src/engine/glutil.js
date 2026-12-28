/**
 * Small WebGL2 helpers for the fluid engine: context, programs, float render targets (single, double-buffered, MRT),
 * and a full-screen triangle. Every failure throws with the GL log; nothing falls back silently.
 */

/**
 * Command. Create a WebGL2 context that can render to half-float textures.
 *
 * @param {HTMLCanvasElement} canvas
 * @returns {{gl: WebGL2RenderingContext, maxTexture: number}}
 * @throws {Error} When WebGL2 or float render targets are missing (the simulation cannot run without them).
 */
export function createContext(canvas) {
  const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, premultipliedAlpha: false});
  if (!gl) throw new Error("This browser has no WebGL2. Penguin Fluid needs WebGL2 to run the simulation on the GPU.");
  const float = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  if (!float) throw new Error("This GPU cannot render to floating-point textures (EXT_color_buffer_float), which the simulation needs.");
  gl.getExtension("OES_texture_float_linear");  // only used for optional float32 reads; half floats filter in core WebGL2
  return {gl, maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE)};
}

const VERTEX = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));  // one triangle that covers the viewport
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Command. Compile one shader stage.
 *
 * @param {WebGL2RenderingContext} gl
 * @param {number} type - gl.VERTEX_SHADER or gl.FRAGMENT_SHADER
 * @param {string} source
 * @returns {WebGLShader}
 */
function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const numbered = source.split("\n").map((line, i) => `${String(i + 1).padStart(4)} ${line}`).join("\n");
    throw new Error(`Shader compile failed:\n${gl.getShaderInfoLog(shader)}\n${numbered}`);
  }
  return shader;
}

/**
 * A linked full-screen program with cached uniform locations.
 */
export class Program {
  /**
   * Command. Compile and link a fragment shader with the shared full-screen vertex shader.
   *
   * @param {WebGL2RenderingContext} gl
   * @param {string} fragment - GLSL ES 3.00 fragment source
   * @param {string} name - for error messages
   */
  constructor(gl, fragment, name) {
    this.gl = gl;
    this.name = name;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Program ${name} link failed: ${gl.getProgramInfoLog(program)}`);
    this.program = program;
    this.uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      this.uniforms[info.name.replace(/\[0\]$/, "")] = {location: gl.getUniformLocation(program, info.name), type: info.type, size: info.size};
    }
  }

  /**
   * Command. Bind the program, its textures and uniforms. Textures are WebGLTexture values; numbers and arrays set
   * float uniforms by the uniform's declared type. Unknown names are ignored, because the GLSL compiler removes unused
   * uniforms and a pass may pass a shared set.
   *
   * @param {Object<string, any>} values
   */
  use(values) {
    const gl = this.gl;
    gl.useProgram(this.program);
    let unit = 0;
    for (const [name, value] of Object.entries(values)) {
      const uniform = this.uniforms[name];
      if (!uniform) continue;
      const {location, type} = uniform;
      if (value instanceof WebGLTexture) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(location, unit++);
      } else if (type === gl.FLOAT) gl.uniform1f(location, value);
      else if (type === gl.INT || type === gl.BOOL) gl.uniform1i(location, value);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, value);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, value);
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(location, false, value);
      else throw new Error(`Program ${this.name}: uniform ${name} has an unsupported type ${type}`);
    }
  }
}

/** Texture formats by channel count: internal format, format, filterable half floats. */
const FORMATS = {
  1: {internal: "R16F", format: "RED"},
  2: {internal: "RG16F", format: "RG"},
  4: {internal: "RGBA16F", format: "RGBA"},
};

/**
 * Command. Create a half-float texture.
 *
 * @param {WebGL2RenderingContext} gl
 * @param {number} width
 * @param {number} height
 * @param {1|2|4} channels
 * @param {boolean} [linear=true] - linear filtering (else nearest)
 * @returns {WebGLTexture}
 */
export function createTexture(gl, width, height, channels, linear = true) {
  const {internal, format} = FORMATS[channels];
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const filter = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl[internal], width, height, 0, gl[format], gl.HALF_FLOAT, null);
  return texture;
}

/**
 * A render target: one framebuffer with one or more half-float colour attachments of the same size.
 */
export class Target {
  /**
   * Command. Allocate textures and a framebuffer.
   *
   * @param {WebGL2RenderingContext} gl
   * @param {number} width
   * @param {number} height
   * @param {(1|2|4)[]} channels - one entry per attachment (MRT when more than one)
   * @param {boolean} [linear=true]
   */
  constructor(gl, width, height, channels, linear = true) {
    this.gl = gl;
    this.width = width;
    this.height = height;
    this.channels = channels;
    this.textures = channels.map(c => createTexture(gl, width, height, c, linear));
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    this.textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(this.textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Framebuffer ${width}x${height} [${channels}] incomplete: 0x${status.toString(16)}`);
    this.texel = [1 / width, 1 / height];
  }

  /** The first (or only) texture. */
  get texture() { return this.textures[0]; }

  /** Command. Bind as the draw target with its viewport. */
  bind() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.width, this.height);
  }

  /** Command. Fill every attachment with zero. */
  clear() {
    const gl = this.gl;
    this.bind();
    this.textures.forEach((_, i) => gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]));
  }

  /** Command. Free GPU memory. */
  dispose() {
    this.textures.forEach(t => this.gl.deleteTexture(t));
    this.gl.deleteFramebuffer(this.fbo);
  }

  /**
   * Query. Read one attachment as float32 RGBA (the one read format every float target supports).
   *
   * @param {number} [index=0]
   * @returns {Float32Array} width * height * 4 values, rows bottom to top
   */
  read(index = 0) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[index], 0);
    const out = new Float32Array(this.width * this.height * 4);
    gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.FLOAT, out);
    gl.deleteFramebuffer(fbo);
    return out;
  }

  /**
   * Command. Upload float32 RGBA data into one attachment (only its first `channels` values per texel are kept).
   *
   * @param {Float32Array} rgba - width * height * 4 values
   * @param {number} [index=0]
   */
  write(rgba, index = 0) {
    const gl = this.gl;
    const channels = this.channels[index];
    const packed = channels === 4 ? rgba : new Float32Array(this.width * this.height * channels);
    if (channels !== 4) for (let i = 0, n = this.width * this.height; i < n; i++) for (let c = 0; c < channels; c++) packed[i * channels + c] = rgba[i * 4 + c];
    gl.bindTexture(gl.TEXTURE_2D, this.textures[index]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.width, this.height, gl[FORMATS[channels].format], gl.FLOAT, packed);
  }
}

/**
 * Two targets that swap: read from `read`, render into `write`, then `swap()`.
 */
export class DoubleTarget {
  /**
   * Command. Allocate both targets.
   *
   * @param {WebGL2RenderingContext} gl
   * @param {number} width
   * @param {number} height
   * @param {(1|2|4)[]} channels
   * @param {boolean} [linear=true]
   */
  constructor(gl, width, height, channels, linear = true) {
    this.read = new Target(gl, width, height, channels, linear);
    this.write = new Target(gl, width, height, channels, linear);
  }
  get width() { return this.read.width; }
  get height() { return this.read.height; }
  get texel() { return this.read.texel; }
  /** Command. Exchange read and write. */
  swap() { [this.read, this.write] = [this.write, this.read]; }
  /** Command. Zero both. */
  clear() { this.read.clear(); this.write.clear(); }
  /** Command. Free both. */
  dispose() { this.read.dispose(); this.write.dispose(); }
}

/**
 * Command. Draw the full-screen triangle into the bound target.
 *
 * @param {WebGL2RenderingContext} gl
 */
export function drawQuad(gl) {
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
