/** Small WebGL2 helpers. Every failure throws with the driver's message: nothing is ignored. */

/** Command. Compile and link a program from GLSL ES 3.00 sources; throws with the info log on any error. */
export function createProgram(gl, vertexSource, fragmentSource, name) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`${name} shader: ${gl.getShaderInfoLog(shader)}`);
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${name} program: ${gl.getProgramInfoLog(program)}`);
  return program;
}

/** Query. Uniform locations of a program as an object keyed by name (every active uniform). */
export function uniformsOf(gl, program) {
  const out = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const {name} = gl.getActiveUniform(program, i);
    out[name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, name);
  }
  return out;
}

/** Command. Create a 2D texture with nearest or linear filtering and clamped edges; pixel data may be null. `internal`/`format`/`type` as for texImage2D. */
export function createTexture(gl, {width, height, internal = gl.RGBA8, format = gl.RGBA, type = gl.UNSIGNED_BYTE, data = null, linear = false}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
  const filter = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** Command. Throw if the GL context has an error pending (call after a block of GL work you want to verify). */
export function checkGl(gl, where) {
  const e = gl.getError();
  if (e !== gl.NO_ERROR) throw new Error(`WebGL error 0x${e.toString(16)} at ${where}`);
}

/** Pure function. Full-screen triangle vertex shader source (no attributes: uses gl_VertexID). */
export const FULLSCREEN_VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
