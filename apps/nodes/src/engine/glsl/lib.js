/*
  GLSL library chunks shared by every node shader.

  A chunk is {name, deps, code}. compile.js includes a chunk only when a node's code (or an included chunk) calls one of
  the functions the chunk defines, so each shader stays small and compiles fast. Every chunk's functions are listed in
  `provides`; detection is by the regex /\bname\s*\(/.

  Conventions (all chunks):
  - Every pattern is periodic: `period` is the repeat count across the 0..1 texture, so every texture tiles seamlessly.
    Callers pass p = uv * period.
  - `seed` is a float; different seeds give unrelated patterns.
  - Noises return about -1..1 unless the name ends in 01 (0..1).
*/

import noiseChunks from "./chunks-noise.js";
import filterChunks from "./chunks-filter.js";
import adjustChunks from "./chunks-adjust.js";

/** @typedef {{name: string, provides: string[], deps: string[], code: string}} Chunk */

/** @type {Chunk[]} the base chunks; CHUNKS adds the per-area files */
const BASE = [
  {
    name: "hash",
    provides: ["pcg3d", "hash21", "hash22", "hash23", "hash11", "hash31"],
    deps: [],
    code: /* glsl */ `
// PCG3D hash (Jarzynski & Olano 2020): integer in, well-mixed integers out.
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
const float INV_U32 = 1.0 / 4294967296.0;
uvec3 hashKey(vec2 cell, float seed) { return uvec3(ivec3(int(floor(cell.x)), int(floor(cell.y)), int(floor(seed * 7919.0)))); }
float hash21(vec2 cell, float seed) { return float(pcg3d(hashKey(cell, seed)).x) * INV_U32; }
vec2 hash22(vec2 cell, float seed) { return vec2(pcg3d(hashKey(cell, seed)).xy) * INV_U32; }
vec3 hash23(vec2 cell, float seed) { return vec3(pcg3d(hashKey(cell, seed))) * INV_U32; }
float hash11(float n, float seed) { return hash21(vec2(n, 0.0), seed); }
float hash31(vec3 p, float seed) { return float(pcg3d(uvec3(ivec3(floor(p))) + uvec3(0u, 0u, uint(int(floor(seed * 7919.0))))).x) * INV_U32; }
`,
  },
  {
    name: "wrapcell",
    provides: ["wrapCell"],
    deps: [],
    code: /* glsl */ `
// A lattice cell wrapped into 0..period, so the pattern repeats exactly once per period.
vec2 wrapCell(vec2 cell, vec2 period) { return mod(cell, period); }
`,
  },
  {
    name: "value",
    provides: ["valueNoise"],
    deps: ["hash", "wrapcell"],
    code: /* glsl */ `
// Periodic value noise, -1..1. Quintic interpolation of random lattice values.
float valueNoise(vec2 p, vec2 period, float seed) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(wrapCell(i, period), seed);
  float b = hash21(wrapCell(i + vec2(1.0, 0.0), period), seed);
  float c = hash21(wrapCell(i + vec2(0.0, 1.0), period), seed);
  float d = hash21(wrapCell(i + vec2(1.0, 1.0), period), seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 2.0 - 1.0;
}
`,
  },
  {
    name: "perlin",
    provides: ["perlinNoise"],
    deps: ["hash", "wrapcell"],
    code: /* glsl */ `
// Periodic Perlin gradient noise, about -1..1. phase rotates every gradient (flow noise): animating it never breaks tiling.
vec2 perlinGrad(vec2 cell, vec2 period, float seed, float phase) {
  float a = hash21(wrapCell(cell, period), seed) * 6.2831853 + phase;
  return vec2(cos(a), sin(a));
}
float perlinNoise(vec2 p, vec2 period, float seed, float phase) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(perlinGrad(i, period, seed, phase), f);
  float b = dot(perlinGrad(i + vec2(1.0, 0.0), period, seed, phase), f - vec2(1.0, 0.0));
  float c = dot(perlinGrad(i + vec2(0.0, 1.0), period, seed, phase), f - vec2(0.0, 1.0));
  float d = dot(perlinGrad(i + vec2(1.0, 1.0), period, seed, phase), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.414;
}
`,
  },
  {
    name: "simplex",
    provides: ["simplexNoise"],
    deps: ["hash"],
    code: /* glsl */ `
// Periodic 2D simplex noise after psrdnoise (Gustavson & McEwan 2022), about -1..1. The y period must be even: odd rows
// of the skewed grid are offset by half a cell, so an odd y period would not meet itself. phase rotates the gradients.
float simplexNoise(vec2 x, vec2 period, float seed, float phase) {
  vec2 uv = vec2(x.x + x.y * 0.5, x.y);
  vec2 i0 = floor(uv), f0 = fract(uv);
  float cmp = step(f0.y, f0.x);
  vec2 o1 = vec2(cmp, 1.0 - cmp);
  vec2 v0 = vec2(i0.x - i0.y * 0.5, i0.y);
  vec2 v1 = vec2(v0.x + o1.x - o1.y * 0.5, v0.y + o1.y);
  vec2 v2 = vec2(v0.x + 0.5, v0.y + 1.0);
  vec2 x0 = x - v0, x1 = x - v1, x2 = x - v2;
  vec3 xw = mod(vec3(v0.x, v1.x, v2.x), period.x);
  vec3 yw = mod(vec3(v0.y, v1.y, v2.y), period.y);
  vec3 iu = floor(xw + 0.5 * yw + 0.5), iv = floor(yw + 0.5);
  vec3 psi = vec3(hash21(vec2(iu.x, iv.x), seed), hash21(vec2(iu.y, iv.y), seed), hash21(vec2(iu.z, iv.z), seed)) * 6.2831853 + phase;
  vec3 gx = cos(psi), gy = sin(psi);
  vec3 w = max(0.8 - vec3(dot(x0, x0), dot(x1, x1), dot(x2, x2)), 0.0);
  vec3 w4 = w * w * w * w;
  vec3 gdotx = vec3(gx.x * x0.x + gy.x * x0.y, gx.y * x1.x + gy.y * x1.y, gx.z * x2.x + gy.z * x2.y);
  return 10.9 * dot(w4, gdotx);
}
`,
  },
  {
    name: "worley",
    provides: ["worley", "cellPoint"],
    deps: ["hash", "wrapcell"],
    code: /* glsl */ `
// The jittered feature point of a lattice cell, in that cell's own coordinates (0..1 when jitter is 1).
vec2 cellPoint(vec2 cell, vec2 period, float seed, float jitter) { return 0.5 + (hash22(wrapCell(cell, period), seed) - 0.5) * jitter; }
// Distance by metric: 0 Euclidean, 1 Manhattan, 2 Chebyshev.
float metricDistance(vec2 d, int metric) { return metric == 1 ? abs(d.x) + abs(d.y) : metric == 2 ? max(abs(d.x), abs(d.y)) : length(d); }
// Periodic Worley (cellular) noise. Returns (F1, F2, random id of the nearest cell, unused).
vec4 worley(vec2 p, vec2 period, float seed, float jitter, int metric) {
  vec2 i = floor(p), f = fract(p);
  float f1 = 8.0, f2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    float d = metricDistance(o + cellPoint(i + o, period, seed, jitter) - f, metric);
    if (d < f1) { f2 = f1; f1 = d; id = hash21(wrapCell(i + o, period), seed + 17.0); }
    else if (d < f2) f2 = d;
  }
  return vec4(f1, f2, id, 0.0);
}
`,
  },
  {
    name: "color",
    provides: ["luminance", "rgb2hsv", "hsv2rgb", "srgbToLinear", "linearToSrgb"],
    deps: [],
    code: /* glsl */ `
float luminance(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}
vec3 srgbToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 linearToSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`,
  },
  {
    name: "rotate",
    provides: ["rotate2"],
    deps: [],
    code: /* glsl */ `
// Rotate a vector by an angle in radians, counter-clockwise.
vec2 rotate2(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
`,
  },
];

/** @type {Chunk[]} */
export const CHUNKS = [...BASE, ...noiseChunks, ...filterChunks, ...adjustChunks];

/**
 * Pure function. Names of the chunks a piece of GLSL needs, dependencies first, each once.
 *
 * @param {string} code - GLSL source of a node body
 * @param {Chunk[]} [chunks] - Library to search
 * @returns {string[]} chunk names in inclusion order
 *
 * @example chunksFor("return perlinNoise(uv, vec2(4.0), 1.0, 0.0);") // ["hash", "wrapcell", "perlin"]
 * @example chunksFor("return uv.x;") // []
 */
export function chunksFor(code, chunks = CHUNKS) {
  const byName = new Map(chunks.map(chunk => [chunk.name, chunk]));
  const order = [];
  const visit = name => {
    if (order.includes(name)) return;
    const chunk = byName.get(name);
    if (!chunk) throw new Error(`GLSL chunk "${name}" does not exist`);
    chunk.deps.forEach(visit);
    order.push(name);
    scan(chunk.code, name);
  };
  const scan = (text, self) => {
    for (const chunk of chunks)
      if (chunk.name !== self && chunk.provides.some(fn => new RegExp(`\\b${fn}\\s*\\(`).test(text))) visit(chunk.name);
  };
  scan(code, null);
  return order;
}

/**
 * Pure function. The GLSL source of the named chunks, joined in order.
 *
 * @param {string[]} names - From chunksFor
 * @param {Chunk[]} [chunks]
 * @returns {string}
 *
 * @example libSource(["rotate"]).includes("vec2 rotate2") // true
 */
export function libSource(names, chunks = CHUNKS) {
  return names.map(name => chunks.find(chunk => chunk.name === name).code).join("\n");
}
