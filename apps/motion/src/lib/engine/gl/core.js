// WebGL2 plumbing for the compositor: program compilation, uniform upload, textures and a pool of render targets.
// Every full-frame pass draws one oversized triangle generated from gl_VertexID (no vertex buffers), so a pass is
// "bind target, bind program, set uniforms, drawArrays(3)".

/** Vertex shader of every full-frame pass: one triangle covering the viewport; vUv is 0..1 with y up. */
export const FULLSCREEN_VS = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** GLSL helpers shared by effects, transitions and the compositor passes (prepended after the uniforms). */
export const GLSL_HELPERS = /* glsl */ `
const vec3 LUMA709 = vec3(0.2126, 0.7152, 0.0722);
float luma(vec3 c) { return dot(c, LUMA709); }
vec4 unpremultiply(vec4 c) { return c.a > 1e-5 ? vec4(c.rgb / c.a, c.a) : vec4(0.0); }
vec4 premultiply(vec4 c) { return vec4(c.rgb * c.a, c.a); }
float insideUv(vec2 uv) { return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 rgbToYcc(vec3 c) { float y = luma(c); return vec3(y, (c.b - y) / 1.8556, (c.r - y) / 1.5748); }
vec3 yccToRgb(vec3 c) { float r = c.x + 1.5748 * c.z; float b = c.x + 1.8556 * c.y; return vec3(r, (c.x - 0.2126 * r - 0.0722 * b) / 0.7152, b); }
vec3 hueRotate(vec3 c, float degrees) {
  // rotation about the grey axis (Rodrigues), keeps luminance close and greys untouched
  float a = radians(degrees); float s = sin(a), k = cos(a);
  vec3 axis = vec3(0.57735);
  return c * k + cross(axis, c) * s + axis * dot(axis, c) * (1.0 - k);
}
`;

/**
 * Command. Compiles and links a program; throws with the info log and numbered source on failure.
 *
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertexSource
 * @param {string} fragmentSource
 * @param {string} label - Named in error messages ("effect blur", "generator aurora")
 * @returns {WebGLProgram & {uniforms: Map<string, WebGLUniformLocation|null>, label: string}}
 */
export function createProgram(gl, vertexSource, fragmentSource, label) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(shader);
      const numbered = source.split("\n").map((line, i) => `${String(i + 1).padStart(4)} ${line}`).join("\n");
      gl.deleteShader(shader);
      throw new Error(`GLSL compile error in ${label}:\n${log}\n${numbered}`);
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, vertexSource), fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`GLSL link error in ${label}:\n${gl.getProgramInfoLog(program)}`);
  program.uniforms = new Map();
  program.label = label;
  return program;
}

/**
 * Query. The cached location of a uniform (null when the shader does not use it, which GL allows).
 *
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLProgram & {uniforms: Map}} program
 * @param {string} name
 * @returns {WebGLUniformLocation|null}
 */
function uniformLocation(gl, program, name) {
  let location = program.uniforms.get(name);
  if (location === undefined) { location = gl.getUniformLocation(program, name); program.uniforms.set(name, location); }
  return location;
}

/**
 * Command. Uploads one uniform value to the bound program: number/boolean -> float, length 2/3/4 -> vec, length 9 -> mat3.
 *
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLProgram} program
 * @param {string} name
 * @param {number|boolean|number[]|Float32Array} value
 */
export function setUniform(gl, program, name, value) {
  const location = uniformLocation(gl, program, name);
  if (location === null) return;
  if (typeof value === "number") gl.uniform1f(location, value);
  else if (typeof value === "boolean") gl.uniform1f(location, value ? 1 : 0);
  else if (value.length === 2) gl.uniform2fv(location, value);
  else if (value.length === 3) gl.uniform3fv(location, value);
  else if (value.length === 4) gl.uniform4fv(location, value);
  else if (value.length === 9) gl.uniformMatrix3fv(location, false, value);
  else throw new Error(`Uniform ${name} of ${program.label}: unsupported value ${JSON.stringify(value)}`);
}

/**
 * Command. Binds a texture to a unit and points a sampler uniform at it.
 *
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLProgram} program
 * @param {string} name
 * @param {WebGLTexture} texture
 * @param {number} unit
 */
export function setTexture(gl, program, name, texture, unit) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const location = uniformLocation(gl, program, name);
  if (location !== null) gl.uniform1i(location, unit);
}

/**
 * Command. A texture with linear filtering and clamped edges, storage not yet allocated.
 *
 * @param {WebGL2RenderingContext} gl
 * @returns {WebGLTexture}
 */
export function createTexture(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

/**
 * A pool of offscreen render targets (texture + framebuffer) keyed by size. acquire() hands out a free target of the
 * size (allocating only the first time a size is needed at that depth), release() gives it back, so a steady stream of
 * frames allocates nothing. Targets are RGBA16F when the GPU can render to half floats (headroom for glows and adds,
 * no banding in long blurs), else RGBA8.
 */
export class TargetPool {
  /**
   * @param {WebGL2RenderingContext} gl
   * @param {boolean} float - Use RGBA16F targets
   */
  constructor(gl, float) {
    this.gl = gl;
    this.float = float;
    this.free = new Map();  // "w x h" -> target[]
    this.all = [];
  }

  /**
   * Command. A free render target of the given size (contents undefined).
   *
   * @param {number} width
   * @param {number} height
   * @returns {{texture: WebGLTexture, framebuffer: WebGLFramebuffer, width: number, height: number}}
   */
  acquire(width, height) {
    const key = `${width}x${height}`;
    const list = this.free.get(key);
    if (list?.length) return list.pop();
    const gl = this.gl;
    const texture = createTexture(gl);
    if (this.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error(`Render target ${key} incomplete (status 0x${status.toString(16)})`);
    const target = {texture, framebuffer, width, height, key};
    this.all.push(target);
    return target;
  }

  /**
   * Command. Returns a target to the pool.
   *
   * @param {{key: string}} target
   */
  release(target) {
    if (!this.free.has(target.key)) this.free.set(target.key, []);
    this.free.get(target.key).push(target);
  }

  /** Command. Deletes every target (size change, dispose). */
  clear() {
    for (const target of this.all) { this.gl.deleteTexture(target.texture); this.gl.deleteFramebuffer(target.framebuffer); }
    this.all = [];
    this.free.clear();
  }
}
