// Small WebGL2 helper layer: programs, render targets, double buffers.

export const VERT = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;

export class Program {
  constructor(gl, fragSrc, vertSrc = VERT, name = 'prog') {
    this.gl = gl;
    this.name = name;
    const vs = compile(gl, gl.VERTEX_SHADER, vertSrc, name);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fragSrc, name);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`Link error in ${name}: ${gl.getProgramInfoLog(p)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = p;
    this.uniforms = {};
    this.samplers = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    let unit = 0;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const nm = info.name.replace(/\[0\]$/, '');
      const loc = gl.getUniformLocation(p, info.name);
      this.uniforms[nm] = { loc, type: info.type, size: info.size };
      if (info.type === gl.SAMPLER_2D) this.samplers[nm] = unit++;
    }
  }
  use() { this.gl.useProgram(this.program); return this; }
  set(vals) {
    const gl = this.gl;
    for (const k in vals) {
      const u = this.uniforms[k];
      if (!u) continue;
      const v = vals[k];
      if (v === undefined || v === null) continue;
      if (this.samplers[k] !== undefined) {
        const unit = this.samplers[k];
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v.tex || v);
        gl.uniform1i(u.loc, unit);
      } else if (typeof v === 'number') {
        if (u.type === gl.INT || u.type === gl.BOOL) gl.uniform1i(u.loc, v | 0);
        else gl.uniform1f(u.loc, v);
      } else if (typeof v === 'boolean') {
        if (u.type === gl.FLOAT) gl.uniform1f(u.loc, v ? 1 : 0);
        else gl.uniform1i(u.loc, v ? 1 : 0);
      } else if (v.length === 2) gl.uniform2f(u.loc, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(u.loc, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(u.loc, v[0], v[1], v[2], v[3]);
    }
    return this;
  }
}

function compile(gl, type, src, name) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    throw new Error(`Shader compile error in ${name}: ${log}`);
  }
  return s;
}

export const FORMATS = {
  rgba16f: (gl) => ({ internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, bytes: 8 }),
  rg16f: (gl) => ({ internal: gl.RG16F, format: gl.RG, type: gl.HALF_FLOAT, bytes: 4 }),
  r16f: (gl) => ({ internal: gl.R16F, format: gl.RED, type: gl.HALF_FLOAT, bytes: 2 }),
  r8: (gl) => ({ internal: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, bytes: 1 }),
  rgba8: (gl) => ({ internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, bytes: 4 }),
};

export function createTarget(gl, w, h, fmtName, filter = 'linear') {
  const f = FORMATS[fmtName](gl);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const flt = filter === 'linear' ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, flt);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, flt);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, f.internal, w, h, 0, f.format, f.type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { tex, fbo, w, h, texel: [1 / w, 1 / h], fmt: fmtName, bytes: w * h * f.bytes, filter };
}

export function destroyTarget(gl, t) {
  if (!t) return;
  gl.deleteTexture(t.tex);
  gl.deleteFramebuffer(t.fbo);
}

export class Double {
  constructor(gl, w, h, fmt, filter = 'linear') {
    this.gl = gl;
    this.a = createTarget(gl, w, h, fmt, filter);
    this.b = createTarget(gl, w, h, fmt, filter);
    this.w = w; this.h = h; this.fmt = fmt; this.texel = this.a.texel;
  }
  get read() { return this.a; }
  get write() { return this.b; }
  swap() { const t = this.a; this.a = this.b; this.b = t; }
  destroy() { destroyTarget(this.gl, this.a); destroyTarget(this.gl, this.b); }
}

// Can we render to this format?
export function testRenderable(gl, fmtName) {
  const t = createTarget(gl, 4, 4, fmtName);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  destroyTarget(gl, t);
  return ok;
}
