// WebGL2 compositor: layer sources -> effect chains -> blend onto a project-sized comp buffer.
import { hexToRgb, hsv2rgb, clamp } from './util.js';
import { BLEND_INDEX } from './project.js';

const VERT = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
vec4 unpremul(vec4 c){ return c.a > 0.0001 ? vec4(c.rgb / c.a, c.a) : vec4(0.0); }
vec4 premul(vec4 c){ return vec4(c.rgb * c.a, c.a); }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

const FRAGS = {};
const SAMPLERS = {};
function def(name, samplers, body) {
  FRAGS[name] = HEAD + body;
  SAMPLERS[name] = samplers;
}

def('copy', ['uTex'], `uniform sampler2D uTex; void main(){ fragColor = texture(uTex, vUv); }`);

def('screen', ['uTex'], `uniform sampler2D uTex; uniform vec2 uRes;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  float n = hash12(gl_FragCoord.xy) - 0.5;
  fragColor = vec4(clamp(c + n / 255.0, 0.0, 1.0), 1.0);
}`);

def('colorBasic', ['uTex'], `uniform sampler2D uTex;
uniform float uExp, uCon, uHi, uSh, uSat, uVib, uTemp, uTint, uHue;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  vec3 rgb = c.rgb * exp2(uExp);
  rgb.r *= 1.0 + 0.3 * uTemp; rgb.b *= 1.0 - 0.3 * uTemp;
  rgb.g *= 1.0 - 0.22 * uTint; rgb.r *= 1.0 + 0.06 * uTint; rgb.b *= 1.0 + 0.06 * uTint;
  float l = clamp(luma(rgb), 0.0, 1.0);
  rgb += uSh * 0.35 * pow(1.0 - l, 2.0) + uHi * 0.35 * pow(l, 2.0);
  rgb = (rgb - 0.45) * (1.0 + uCon) + 0.45;
  l = luma(rgb);
  float mx = max(max(rgb.r, rgb.g), rgb.b), mn = min(min(rgb.r, rgb.g), rgb.b);
  float sat = uSat * (1.0 + uVib * (1.0 - clamp(mx - mn, 0.0, 1.0)));
  rgb = mix(vec3(l), rgb, sat);
  if (abs(uHue) > 0.01) {
    float a = radians(uHue), cs = cos(a), sn = sin(a);
    mat3 m = mat3(
      0.299 + 0.701*cs + 0.168*sn, 0.299 - 0.299*cs - 0.328*sn, 0.299 - 0.3*cs + 1.25*sn,
      0.587 - 0.587*cs + 0.330*sn, 0.587 + 0.413*cs + 0.035*sn, 0.587 - 0.588*cs - 1.05*sn,
      0.114 - 0.114*cs - 0.497*sn, 0.114 - 0.114*cs + 0.292*sn, 0.114 + 0.886*cs - 0.203*sn);
    rgb = m * rgb;
  }
  fragColor = premul(vec4(max(rgb, 0.0), c.a));
}`);

def('wheels', ['uTex'], `uniform sampler2D uTex; uniform vec3 uLift, uGamma, uGain;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  vec3 rgb = c.rgb * uGain + uLift * (1.0 - clamp(c.rgb, 0.0, 1.0));
  rgb = pow(max(rgb, 0.0), 1.0 / uGamma);
  fragColor = premul(vec4(rgb, c.a));
}`);

def('curves', ['uTex', 'uLut'], `uniform sampler2D uTex, uLut;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  vec3 v = clamp(c.rgb, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0;
  vec3 o = vec3(texture(uLut, vec2(v.r, 0.5)).r, texture(uLut, vec2(v.g, 0.5)).g, texture(uLut, vec2(v.b, 0.5)).b);
  fragColor = premul(vec4(o, c.a));
}`);

def('tint', ['uTex'], `uniform sampler2D uTex; uniform vec3 uSh, uHi; uniform float uAmt;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  float l = clamp(luma(c.rgb), 0.0, 1.0);
  vec3 d = mix(uSh, uHi, l);
  fragColor = premul(vec4(mix(c.rgb, d, uAmt), c.a));
}`);

def('invert', ['uTex'], `uniform sampler2D uTex; uniform float uAmt;
void main(){ vec4 c = unpremul(texture(uTex, vUv)); fragColor = premul(vec4(mix(c.rgb, 1.0 - c.rgb, uAmt), c.a)); }`);

def('blur1d', ['uTex'], `uniform sampler2D uTex; uniform vec2 uStep; uniform float uSigma;
void main(){
  float s = max(uSigma, 0.01);
  int n = int(min(ceil(s * 2.6), 24.0));
  vec4 sum = texture(uTex, vUv); float wsum = 1.0;
  for (int i = 1; i <= 24; i++) {
    if (i > n) break;
    float fi = float(i);
    float w = exp(-0.5 * fi * fi / (s * s));
    sum += w * (texture(uTex, vUv + uStep * fi) + texture(uTex, vUv - uStep * fi));
    wsum += 2.0 * w;
  }
  fragColor = sum / wsum;
}`);

def('dirBlur', ['uTex'], `uniform sampler2D uTex; uniform vec2 uDir;
void main(){
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 33; i++) {
    float t = float(i) / 32.0 - 0.5;
    sum += texture(uTex, vUv + uDir * t);
  }
  fragColor = sum / 33.0;
}`);

def('sharpen', ['uTex'], `uniform sampler2D uTex; uniform vec2 uTexel; uniform float uAmt;
void main(){
  vec4 c = texture(uTex, vUv);
  vec4 b = (texture(uTex, vUv + vec2(uTexel.x, 0.0)) + texture(uTex, vUv - vec2(uTexel.x, 0.0)) + texture(uTex, vUv + vec2(0.0, uTexel.y)) + texture(uTex, vUv - vec2(0.0, uTexel.y))) * 0.25;
  vec4 o = c + (c - b) * uAmt;
  o.a = c.a; o.rgb = max(o.rgb, 0.0);
  fragColor = o;
}`);

def('thresh', ['uTex'], `uniform sampler2D uTex; uniform float uThr;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  float m = max(max(c.r, c.g), c.b);
  float k = max(m - uThr, 0.0) / max(1.0 - uThr, 0.05);
  fragColor = vec4(c.rgb * k * c.a, clamp(k, 0.0, 1.0) * c.a);
}`);

def('glowMix', ['uTex', 'uGlow'], `uniform sampler2D uTex, uGlow; uniform vec3 uTint; uniform float uInt;
void main(){
  vec4 s = texture(uTex, vUv);
  vec4 g = texture(uGlow, vUv);
  vec4 o = s + g * vec4(uTint * uInt, uInt);
  fragColor = vec4(o.rgb, min(o.a, 1.0));
}`);

def('chroma', ['uTex'], `uniform sampler2D uTex; uniform vec3 uKey; uniform vec3 uMask;
uniform float uSim, uSmooth, uSpill, uChoke; uniform vec2 uFeather;
vec2 cbcr(vec3 c){ return vec2(-0.168736*c.r - 0.331264*c.g + 0.5*c.b, 0.5*c.r - 0.418688*c.g - 0.081312*c.b); }
vec2 chromaN(vec3 c){ return cbcr(c) / max(max(max(c.r, c.g), c.b), 0.25); }
float keyA(vec2 uv){
  vec4 s = unpremul(texture(uTex, uv));
  float d = distance(chromaN(s.rgb), chromaN(uKey)) * 2.0;
  return smoothstep(uSim, uSim + uSmooth + 0.0001, d) * s.a;
}
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  float a = keyA(vUv);
  if (uFeather.x > 0.0) {
    a += keyA(vUv + vec2(uFeather.x, 0.0)) + keyA(vUv - vec2(uFeather.x, 0.0)) + keyA(vUv + vec2(0.0, uFeather.y)) + keyA(vUv - vec2(0.0, uFeather.y));
    a /= 5.0;
  }
  a = clamp((a - uChoke) / max(1.0 - uChoke, 0.001), 0.0, 1.0);
  vec3 o = c.rgb * (1.0 - uMask);
  float ov = max(max(o.r, o.g), o.b);
  float kv = dot(c.rgb, uMask);
  float nk = min(kv, mix(kv, ov, uSpill));
  vec3 rgb = c.rgb + uMask * (nk - kv);
  fragColor = vec4(rgb * a, a);
}`);

def('vignette', ['uTex'], `uniform sampler2D uTex; uniform float uAmt, uSize, uSoft, uRound, uAsp;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  vec2 p = (vUv - 0.5) * 2.0;
  p.x *= mix(1.0, uAsp, uRound);
  float d = length(p) / mix(1.0, uAsp, uRound * 0.5);
  float v = smoothstep(uSize, uSize + uSoft, d * 0.78);
  vec3 rgb = uAmt >= 0.0 ? c.rgb * (1.0 - uAmt * v) : mix(c.rgb, vec3(1.0), -uAmt * v);
  fragColor = premul(vec4(rgb, c.a));
}`);

def('grain', ['uTex'], `uniform sampler2D uTex; uniform vec2 uRes; uniform float uAmt, uSize, uSeed;
void main(){
  vec4 c = unpremul(texture(uTex, vUv));
  vec2 g = floor(vUv * uRes / uSize);
  float n = hash12(g + uSeed * 17.31) + hash12(g * 1.7 + uSeed * 3.1) - 1.0;
  float l = luma(c.rgb);
  float w = 0.4 + 0.6 * (1.0 - abs(l * 2.0 - 1.0));
  fragColor = premul(vec4(c.rgb + n * uAmt * w, c.a));
}`);

def('aberration', ['uTex'], `uniform sampler2D uTex; uniform vec2 uOff;
void main(){
  vec2 d = (vUv - 0.5) * uOff * 2.0;
  vec4 a = texture(uTex, vUv + d), b = texture(uTex, vUv), c = texture(uTex, vUv - d);
  fragColor = vec4(a.r, b.g, c.b, max(max(a.a, b.a), c.a));
}`);

def('pixelate', ['uTex'], `uniform sampler2D uTex; uniform vec2 uRes; uniform float uSize;
void main(){
  vec2 g = uRes / uSize;
  fragColor = texture(uTex, (floor(vUv * g) + 0.5) / g);
}`);

def('wave', ['uTex'], `uniform sampler2D uTex; uniform vec2 uAmp; uniform vec2 uDir; uniform float uFreq, uPhase;
void main(){
  vec2 perp = vec2(-uDir.y, uDir.x);
  float w = sin(dot(vUv, uDir) * uFreq * 6.2831853 + uPhase * 6.2831853);
  fragColor = texture(uTex, vUv + perp * w * uAmp);
}`);

// Layer compositor with transform, crop, transition masks and blend modes.
def('comp', ['uBack', 'uLayer'], `uniform sampler2D uBack, uLayer;
uniform vec2 uOut, uLayerSize, uPos, uScale, uAnchor;
uniform float uRot, uOpacity, uBlend, uTrans, uTransP;
uniform vec4 uCrop;
vec3 blendMode(float m, vec3 b, vec3 s){
  if (m < 0.5) return s;
  if (m < 1.5) return min(b + s, 1.0);
  if (m < 2.5) return 1.0 - (1.0 - b) * (1.0 - s);
  if (m < 3.5) return b * s;
  if (m < 4.5) return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
  if (m < 5.5) { vec3 d = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b)); return mix(b - (1.0 - 2.0 * s) * b * (1.0 - b), b + (2.0 * s - 1.0) * (d - b), step(0.5, s)); }
  if (m < 6.5) return max(b, s);
  if (m < 7.5) return min(b, s);
  if (m < 8.5) return abs(b - s);
  return min(b / max(1.0 - s, 0.001), 1.0);
}
void main(){
  vec4 back = texture(uBack, vUv);
  vec2 p = (vUv - 0.5) * uOut; p.y = -p.y;
  p -= uPos;
  float c = cos(uRot), s = sin(uRot);
  p = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  p /= max(uScale, vec2(0.0001));
  vec2 pxScale = uScale;
  p += uAnchor;
  vec2 uvL = p / uLayerSize + 0.5;
  vec2 half_ = uLayerSize * 0.5;
  vec2 lim = half_ - abs(p);
  float cov = clamp(min(lim.x * pxScale.x, lim.y * pxScale.y) + 0.5, 0.0, 1.0);
  // crop (fractions of layer): left, right, top, bottom
  float cl = (uvL.x - uCrop.x) * uLayerSize.x * pxScale.x + 0.5;
  float cr = (1.0 - uCrop.y - uvL.x) * uLayerSize.x * pxScale.x + 0.5;
  float ct = (uvL.y - uCrop.z) * uLayerSize.y * pxScale.y + 0.5;
  float cb = (1.0 - uCrop.w - uvL.y) * uLayerSize.y * pxScale.y + 0.5;
  cov *= clamp(min(min(cl, cr), min(ct, cb)), 0.0, 1.0);
  vec2 tuv = vec2(uvL.x, 1.0 - uvL.y);
  vec4 L = cov > 0.0 ? texture(uLayer, clamp(tuv, 0.0, 1.0)) : vec4(0.0);
  float a = L.a * cov * uOpacity;
  vec3 cs = L.a > 0.0001 ? L.rgb / L.a : vec3(0.0);
  // transition mask
  float m = 1.0;
  float tp = uTransP;
  float asp = uOut.x / uOut.y;
  float soft = 0.08;
  if (uTrans > 0.5) {
    float t = uTrans;
    if (t < 1.5) { m = tp; }
    else if (t < 2.5) { cs *= tp; }
    else if (t < 3.5) { m = clamp((tp * (1.0 + soft) - vUv.x) / soft, 0.0, 1.0); }
    else if (t < 4.5) { m = clamp((tp * (1.0 + soft) - (1.0 - vUv.x)) / soft, 0.0, 1.0); }
    else if (t < 5.5) { m = clamp((tp * (1.0 + soft) - vUv.y) / soft, 0.0, 1.0); }
    else if (t < 6.5) { m = clamp((tp * (1.0 + soft) - (1.0 - vUv.y)) / soft, 0.0, 1.0); }
    else if (t < 7.5) { float d = length((vUv - 0.5) * vec2(asp, 1.0)); float r = tp * (length(vec2(asp, 1.0) * 0.5) + soft); m = clamp((r - d) / soft, 0.0, 1.0); }
    else if (t < 8.5) { vec2 q = vUv - 0.5; float ang = atan(q.x, -q.y) / 6.2831853 + 0.5; m = clamp((tp * 1.02 - ang) / 0.02, 0.0, 1.0); }
    else if (t < 9.5) { float f = fract(vUv.x * 12.0); m = clamp((tp * 1.1 - f) / 0.1, 0.0, 1.0); }
    else if (t < 10.5) { float h = hash12(floor(vUv * vec2(40.0 * asp, 40.0))); m = step(h, tp); }
  }
  a *= m;
  vec3 res = back.rgb * (1.0 - a) + clamp(blendMode(uBlend, back.rgb, clamp(cs, 0.0, 1.0)), 0.0, 1.0) * a;
  fragColor = vec4(res, 1.0);
}`);

export const TRANS_INDEX = { fade: 1, dipBlack: 2, wipeR: 3, wipeL: 4, wipeU: 5, wipeD: 6, iris: 7, clock: 8, blinds: 9, pixel: 10 };

function compileProgram(gl, name) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, mk(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FRAGS[name]));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Link ${name}: ${gl.getProgramInfoLog(prog)}`);
  return { prog, locs: {}, samplers: SAMPLERS[name] };
}

export function wheelOffsets(x, y) {
  const r = Math.min(1, Math.hypot(x, y));
  if (r < 1e-4) return [0, 0, 0];
  const hue = (Math.atan2(y, x) * 180) / Math.PI;
  const [cr, cg, cb] = hsv2rgb(hue, 1, 1);
  const avg = (cr + cg + cb) / 3;
  return [(cr - avg) * r, (cg - avg) * r, (cb - avg) * r];
}

export function buildCurveLut(curves) {
  const data = new Uint8Array(256 * 4);
  const chans = ['r', 'g', 'b'];
  const fns = {};
  for (const k of ['m', 'r', 'g', 'b']) fns[k] = curveFn(curves[k] || [[0, 0], [1, 1]]);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const m = fns.m(x);
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(clamp(fns[chans[c]](m), 0, 1) * 255);
    data[i * 4 + 3] = 255;
  }
  return data;
}

// Monotone cubic (Fritsch-Carlson) through control points
export function curveFn(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const n = p.length;
  if (n < 2) return (x) => x;
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1e-6);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

export class Renderer {
  constructor(canvas, w, h) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available in this browser.');
    this.gl = gl;
    this.W = w; this.H = h;
    canvas.width = w; canvas.height = h;
    this.progs = {};
    this.pool = new Map();
    this.sources = new Map();
    this.luts = new Map();
    this.frameNo = 0;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.fmt = { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE, half: false };
    if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) {
      this.fmt = { internal: gl.RGBA16F, type: gl.HALF_FLOAT, half: true };
    }
    this.fbo = gl.createFramebuffer();
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.onLost && this.onLost(); });
    this.comp = [this.alloc(w, h, true), this.alloc(w, h, true)];
  }

  setSize(w, h) {
    if (w === this.W && h === this.H) return;
    const gl = this.gl;
    for (const t of this.comp) { gl.deleteTexture(t.tex); }
    this.W = w; this.H = h;
    this.canvas.width = w; this.canvas.height = h;
    this.comp = [this.alloc(w, h, true), this.alloc(w, h, true)];
  }

  // compile / link / first-draw every shader once so playback never stalls on JIT compilation
  warm() {
    const t = this.getTarget(4, 4);
    this.gl.bindVertexArray(this.vao);
    for (const name of Object.keys(FRAGS)) {
      try { this.pass(name, t, null, SAMPLERS[name].map(() => this.comp[0].tex)); } catch (e) { console.warn('shader warmup failed', name, e); }
    }
    this.release(t);
  }

  program(name) {
    let p = this.progs[name];
    if (!p) p = this.progs[name] = compileProgram(this.gl, name);
    return p;
  }

  alloc(w, h, pinned = false) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.fmt.internal, w, h, 0, gl.RGBA, this.fmt.type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex, w, h, pinned };
  }

  getTarget(w, h) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const key = w + 'x' + h;
    const list = this.pool.get(key);
    if (list && list.length) return list.pop();
    return this.alloc(w, h);
  }

  release(t) {
    if (!t || t.pinned) return;
    const key = t.w + 'x' + t.h;
    let list = this.pool.get(key);
    if (!list) this.pool.set(key, (list = []));
    if (list.length > 6) this.gl.deleteTexture(t.tex);
    else list.push(t);
  }

  pass(name, target, uniforms, texs) {
    const gl = this.gl;
    const P = this.program(name);
    gl.useProgram(P.prog);
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.tex, 0);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.W, this.H);
    }
    for (let i = 0; i < P.samplers.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texs[i]);
      let loc = P.locs[P.samplers[i]];
      if (loc === undefined) loc = P.locs[P.samplers[i]] = gl.getUniformLocation(P.prog, P.samplers[i]);
      gl.uniform1i(loc, i);
    }
    if (uniforms) {
      for (const k in uniforms) {
        let loc = P.locs[k];
        if (loc === undefined) loc = P.locs[k] = gl.getUniformLocation(P.prog, k);
        if (loc === null) continue;
        const v = uniforms[k];
        if (typeof v === 'number') gl.uniform1f(loc, v);
        else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
        else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
        else if (v.length === 4) gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Upload (or reuse) a source texture. ver: any value; re-uploads when it changes.
  source(key, el, w, h, ver) {
    const gl = this.gl;
    let s = this.sources.get(key);
    if (!s) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      s = { tex, ver: undefined, w: 0, h: 0 };
      this.sources.set(key, s);
    }
    s.used = this.frameNo;
    if (s.ver !== ver || s.w !== w || s.h !== h) {
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
        s.ver = ver; s.w = w; s.h = h;
      } catch (e) {
        s.err = e;
      }
    }
    return s;
  }

  dropSource(key) {
    const s = this.sources.get(key);
    if (s) { this.gl.deleteTexture(s.tex); this.sources.delete(key); }
  }

  gcSources() {
    if (this.sources.size < 40) return;
    for (const [k, s] of this.sources) if (this.frameNo - s.used > 120) this.dropSource(k);
  }

  lut(key, build) {
    const gl = this.gl;
    let t = this.luts.get(key);
    if (!t) {
      if (this.luts.size > 24) {
        const first = this.luts.keys().next().value;
        gl.deleteTexture(this.luts.get(first));
        this.luts.delete(first);
      }
      t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, build());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.luts.set(key, t);
    }
    return t;
  }

  // Gaussian blur of cur by sigma (in layer px). Returns new cur (owned).
  blur(cur, sigmaPx, sigmaPy) {
    let tex = cur.tex, tw = cur.tw, th = cur.th;
    let owned = false;
    let sx = sigmaPx, sy = sigmaPy ?? sigmaPx;
    let steps = 0;
    const toFree = [];
    while ((sx > 6 || sy > 6) && steps < 6) {
      const nw = Math.max(2, Math.ceil(tw / 2)), nh = Math.max(2, Math.ceil(th / 2));
      const t = this.getTarget(nw, nh);
      this.pass('copy', t, null, [tex]);
      if (owned) toFree.push(owned);
      owned = t; tex = t.tex; tw = nw; th = nh;
      sx /= 2; sy /= 2; steps++;
    }
    const a = this.getTarget(tw, th);
    this.pass('blur1d', a, { uStep: [1 / tw, 0], uSigma: sx }, [tex]);
    const b = this.getTarget(tw, th);
    this.pass('blur1d', b, { uStep: [0, 1 / th], uSigma: sy }, [a.tex]);
    this.release(a);
    for (const t of toFree) this.release(t);
    if (owned) this.release(owned);
    return { ...cur, tex: b.tex, tw, th, owned: b };
  }

  applyEffect(fx, cur, ctx) {
    const p = fx.p;
    const ps = ctx.pxScale; // layer px per project px
    const next = (name, u, extraTex) => {
      const t = this.getTarget(cur.tw, cur.th);
      this.pass(name, t, u, [cur.tex, ...(extraTex || [])]);
      if (cur.owned) this.release(cur.owned);
      return { ...cur, tex: t.tex, owned: t };
    };
    switch (fx.type) {
      case 'colorBasic':
        return next('colorBasic', { uExp: p.exposure, uCon: p.contrast, uHi: p.highlights, uSh: p.shadows, uSat: p.saturation, uVib: p.vibrance, uTemp: p.temperature, uTint: p.tint, uHue: p.hue });
      case 'wheels': {
        const lo = wheelOffsets(p.liftX, p.liftY), ga = wheelOffsets(p.gammaX, p.gammaY), gn = wheelOffsets(p.gainX, p.gainY);
        const lift = lo.map((v) => v * 0.35 + p.liftM * 0.25);
        const gamma = ga.map((v) => Math.max(0.15, 1 + v * 0.6 + p.gammaM * 0.7));
        const gain = gn.map((v) => Math.max(0, 1 + v * 0.6 + p.gainM * 0.7));
        return next('wheels', { uLift: lift, uGamma: gamma, uGain: gain });
      }
      case 'curves': {
        const key = JSON.stringify(p.curves);
        const lut = this.lut(key, () => buildCurveLut(p.curves));
        return next('curves', {}, [lut]);
      }
      case 'tint':
        return next('tint', { uSh: hexToRgb(p.shadow), uHi: hexToRgb(p.highlight), uAmt: p.amount });
      case 'invert':
        return next('invert', { uAmt: p.amount });
      case 'blur': {
        const s = (p.radius * ps) * 0.5;
        if (s < 0.05) return cur;
        const r = this.blur(cur, s);
        if (cur.owned) this.release(cur.owned);
        return r;
      }
      case 'dirBlur': {
        const a = (p.angle * Math.PI) / 180;
        const len = p.length * ps;
        if (len < 0.2) return cur;
        return next('dirBlur', { uDir: [(Math.cos(a) * len) / cur.w, (-Math.sin(a) * len) / cur.h] });
      }
      case 'sharpen':
        return next('sharpen', { uTexel: [1 / cur.tw, 1 / cur.th], uAmt: p.amount });
      case 'glow': {
        const half = this.getTarget(Math.max(2, cur.tw >> 1), Math.max(2, cur.th >> 1));
        this.pass('thresh', half, { uThr: p.threshold }, [cur.tex]);
        const hc = { tex: half.tex, tw: half.w, th: half.h, w: cur.w, h: cur.h };
        const sig = Math.max(0.3, (p.radius * ps * 0.5) / 2);
        const b = this.blur(hc, sig);
        this.release(half);
        const t = this.getTarget(cur.tw, cur.th);
        this.pass('glowMix', t, { uTint: hexToRgb(p.color), uInt: p.intensity }, [cur.tex, b.tex]);
        this.release(b.owned);
        if (cur.owned) this.release(cur.owned);
        return { ...cur, tex: t.tex, owned: t };
      }
      case 'chroma': {
        const k = hexToRgb(p.key);
        const mx = Math.max(k[0], k[1], k[2]);
        const mask = mx - Math.min(k[0], k[1], k[2]) < 0.2 ? [0, 0, 0] : [k[0] === mx ? 1 : 0, k[1] === mx ? 1 : 0, k[2] === mx ? 1 : 0];
        // only green/blue/red dominant keys get spill handling
        const fe = (p.feather * ps) / cur.w, fy = (p.feather * ps) / cur.h;
        return next('chroma', { uKey: k, uMask: mask, uSim: p.similarity, uSmooth: p.smooth, uSpill: p.spill, uChoke: p.choke, uFeather: [fe, fy] });
      }
      case 'vignette':
        return next('vignette', { uAmt: p.amount, uSize: p.size, uSoft: p.softness, uRound: p.roundness, uAsp: cur.w / cur.h });
      case 'grain':
        return next('grain', { uRes: [cur.w, cur.h], uAmt: p.amount, uSize: Math.max(1, p.size * ps), uSeed: (ctx.frame % 97) + 1 });
      case 'aberration':
        return next('aberration', { uOff: [(p.amount * ps) / cur.w, (p.amount * ps) / cur.h] });
      case 'pixelate':
        return next('pixelate', { uRes: [cur.w, cur.h], uSize: Math.max(1, p.size * ps) });
      case 'wave': {
        const a = (p.angle * Math.PI) / 180;
        return next('wave', { uAmp: [(p.amount * ps) / cur.w, (p.amount * ps) / cur.h], uDir: [Math.cos(a), Math.sin(a)], uFreq: p.freq, uPhase: p.phase });
      }
      default:
        return cur;
    }
  }

  /**
   * layers: [{ key, el, w, h, ver, adjust, fx:[{type,p}], xf:{x,y,sx,sy,rot,ax,ay}, fitScale, opacity, blend, crop:[l,r,t,b], trans:{type,p} }]
   */
  render(layers, bg, frame = 0, projW = 0, projH = 0) {
    const PW = projW || this.W, PH = projH || this.H;
    const gl = this.gl;
    if (this.lost) return;
    this.frameNo++;
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    let back = this.comp[0], front = this.comp[1];
    // clear back with bg colour
    const c = hexToRgb(bg || '#000000');
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, back.tex, 0);
    gl.viewport(0, 0, this.W, this.H);
    gl.clearColor(c[0], c[1], c[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    for (const L of layers) {
      let cur;
      let pxScale;
      if (L.adjust) {
        cur = { tex: back.tex, w: this.W, h: this.H, tw: this.W, th: this.H, owned: null };
        pxScale = this.W / PW;
      } else {
        const s = this.source(L.key, L.el, L.w, L.h, L.ver);
        if (s.err && !s.ver) continue;
        cur = { tex: s.tex, w: L.w, h: L.h, tw: L.w, th: L.h, owned: null };
        pxScale = 1 / (L.fitScale || 1);
      }
      const ctx = { pxScale, frame };
      for (const fx of L.fx || []) {
        try { cur = this.applyEffect(fx, cur, ctx); } catch (e) { console.error('fx failed', fx.type, e); }
      }
      const xf = L.xf;
      const lw = L.adjust ? this.W : L.w * (L.fitScale || 1) * (L.stretch ? 1 : 1);
      const lsz = L.adjust ? [PW, PH] : L.layerSize;
      this.pass('comp', front, {
        uOut: [PW, PH],
        uLayerSize: lsz,
        uPos: [xf.x, xf.y],
        uScale: [xf.sx, xf.sy],
        uAnchor: [xf.ax, xf.ay],
        uRot: (xf.rot * Math.PI) / 180,
        uOpacity: L.opacity,
        uBlend: BEZ(L.blend),
        uTrans: L.trans ? L.trans.id : 0,
        uTransP: L.trans ? L.trans.p : 1,
        uCrop: L.crop || [0, 0, 0, 0],
      }, [back.tex, cur.tex]);
      if (cur.owned) this.release(cur.owned);
      const tmp = back; back = front; front = tmp;
    }
    this.pass('screen', null, { uRes: [this.W, this.H] }, [back.tex]);
    this.gcSources();
  }

  dispose() {
    const gl = this.gl;
    try {
      for (const s of this.sources.values()) gl.deleteTexture(s.tex);
      const ext = gl.getExtension('WEBGL_lose_context');
      ext && ext.loseContext();
    } catch (e) { /* ignore */ }
  }
}

function BEZ(mode) {
  return BLEND_INDEX[mode] ?? 0;
}
