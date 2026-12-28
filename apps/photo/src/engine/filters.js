// GPU filters. A filter works on the active layer's pixels (inside the selection, when there is one) as premultiplied
// half-float textures: blur, sharpen, noise, pixelate, emboss, displacement and two one-click pixel filters.
//
// Every filter: {label, icon, params: [{key, label, type: "number"|"toggle"|"choice", min, max, step, default, unit,
// options}], quick?: true (no dialog), apply({gpu, source, w, h, params, aux}) → a new render target (the caller frees `source`)}.
// A FilterSession runs one filter with a live preview (the compositor draws the result in place of the layer) and then
// either commits it as one history step or cancels it.

const BLUR_TAP_SIGMAS = 3;  // a Gaussian kernel is cut at this many sigmas: beyond it the weight is under 1.2%
const BLUR_MAX_DIRECT_SIGMA = 12;  // wider blurs shrink the image first so the kernel stays under about 72 taps

const COPY = `
uniform sampler2D uSource;
void main() { outColor = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0); }`;

const PREMULTIPLY = `
uniform sampler2D uSource;
void main() { vec4 c = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0); outColor = vec4(c.rgb * c.a, c.a); }`;

const UNPREMULTIPLY = `
uniform sampler2D uSource;
void main() { vec4 c = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0); outColor = c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0); }`;

const BLUR = `
uniform sampler2D uSource;
uniform vec2 uDir;
uniform float uSigma;
uniform int uHalf;
uniform ivec2 uSize;
vec4 tap(ivec2 p) { return (p.x < 0 || p.y < 0 || p.x >= uSize.x || p.y >= uSize.y) ? vec4(0.0) : texelFetch(uSource, p, 0); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), d = ivec2(uDir);
  vec4 sum = tap(p);
  float total = 1.0;
  for (int i = 1; i <= uHalf; i++) {
    float w = exp(-0.5 * float(i * i) / (uSigma * uSigma));
    sum += w * (tap(p + d * i) + tap(p - d * i));
    total += 2.0 * w;
  }
  outColor = sum / total;
}`;

const SCALE = `
uniform sampler2D uSource;
uniform vec2 uSize;
void main() { outColor = texture(uSource, gl_FragCoord.xy / uSize); }`;

const SHARPEN = `
uniform sampler2D uSource;
uniform sampler2D uBlurred;
uniform float uAmount;
uniform float uThreshold;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uSource, p, 0), b = texelFetch(uBlurred, p, 0);
  vec3 diff = s.rgb - b.rgb;
  vec3 keep = step(vec3(uThreshold), abs(diff) / max(s.a, 1e-3));
  outColor = vec4(clamp(s.rgb + diff * uAmount * keep, 0.0, s.a), s.a);
}`;

const NOISE = `
uniform sampler2D uSource;
uniform float uAmount;
uniform float uMono;
uniform float uGauss;
uniform float uSeed;
float h(vec2 p, float k) { vec3 p3 = fract(vec3(p.xyx) * 0.1031 + k * 0.137 + uSeed * 0.0731); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n(vec2 p, float k) { return uGauss > 0.5 ? (h(p, k) + h(p, k + 7.0) + h(p, k + 13.0) - 1.5) * 0.8 : h(p, k) * 2.0 - 1.0; }
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uSource, ip, 0);
  vec3 c = s.a > 0.0 ? s.rgb / s.a : vec3(0.0);
  vec2 p = gl_FragCoord.xy;
  vec3 noise = uMono > 0.5 ? vec3(n(p, 1.0)) : vec3(n(p, 1.0), n(p, 2.0), n(p, 3.0));
  outColor = vec4(clamp(c + noise * uAmount, 0.0, 1.0) * s.a, s.a);
}`;

const PIXELATE = `
uniform sampler2D uSource;
uniform float uCell;
uniform vec2 uSize;
void main() {
  vec2 cell = floor(gl_FragCoord.xy / uCell) * uCell;
  vec4 sum = vec4(0.0);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) sum += texture(uSource, (cell + (vec2(float(i), float(j)) + 0.5) / 4.0 * uCell) / uSize);
  outColor = sum / 16.0;
}`;

const EMBOSS = `
uniform sampler2D uSource;
uniform vec2 uDir;
uniform float uAmount;
uniform ivec2 uSize;
float lum(vec4 c) { return c.a > 0.0 ? dot(c.rgb / c.a, vec3(0.299, 0.587, 0.114)) : 0.5; }
vec4 tap(ivec2 p) { return texelFetch(uSource, clamp(p, ivec2(0), uSize - 1), 0); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uSource, p, 0);
  float e = lum(tap(p + ivec2(uDir))) - lum(tap(p - ivec2(uDir)));
  float v = clamp(0.5 + e * uAmount, 0.0, 1.0);
  outColor = vec4(vec3(v) * s.a, s.a);
}`;

const DISPLACE = `
uniform sampler2D uSource;
uniform sampler2D uMap;
uniform mat3 uMapMatrix;
uniform int uKind;  // 0 noise, 1 waves, 2 ripples, 3 swirl, 4 a layer
uniform vec2 uScale;
uniform vec2 uSize;
uniform float uSeed;
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031 + uSeed * 0.0731); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec2 field(vec2 p) {
  vec2 q = p / uSize.y;
  if (uKind == 0) return vec2(vnoise(q * 24.0) - 0.5, vnoise(q * 24.0 + 17.0) - 0.5) * 2.0;
  if (uKind == 1) return vec2(sin(q.y * 40.0), sin(q.x * 40.0 + 1.0));
  if (uKind == 2) { vec2 c = q - vec2(0.5 * uSize.x / uSize.y, 0.5); float r = length(c); return normalize(c + 1e-5) * sin(r * 60.0); }
  if (uKind == 3) { vec2 c = q - vec2(0.5 * uSize.x / uSize.y, 0.5); return vec2(-c.y, c.x) * 6.0 * exp(-dot(c, c) * 4.0); }
  vec2 uv = (uMapMatrix * vec3(p, 1.0)).xy;
  vec4 m = texture(uMap, uv);
  return (m.rg - 0.5) * 2.0;
}
void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 shifted = p + field(p) * uScale;
  outColor = texture(uSource, shifted / uSize);
}`;

const INVERT = `
uniform sampler2D uSource;
void main() { vec4 s = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0); vec3 c = s.a > 0.0 ? s.rgb / s.a : vec3(0.0); outColor = vec4((1.0 - c) * s.a, s.a); }`;

const DESATURATE = `
uniform sampler2D uSource;
void main() { vec4 s = texelFetch(uSource, ivec2(gl_FragCoord.xy), 0); outColor = vec4(vec3(dot(s.rgb, vec3(0.299, 0.587, 0.114))), s.a); }`;

const BLEND_SELECTION = `
uniform sampler2D uOriginal;
uniform sampler2D uFiltered;
uniform sampler2D uSel;
uniform bool uHasSel;
uniform vec2 uDocSize;
uniform vec2 uOffset;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uOriginal, p, 0), b = texelFetch(uFiltered, p, 0);
  float m = uHasSel ? texture(uSel, (gl_FragCoord.xy + uOffset) / uDocSize).r : 1.0;
  outColor = mix(a, b, m);
}`;

/**
 * Pure function. How a Gaussian blur of radius `sigma` is run: halve the image `halvings` times first when the blur is
 * wide (so the kernel stays short), blur at the reduced sigma, then scale back up.
 *
 * @param {number} sigma - Standard deviation in pixels
 * @returns {{halvings: number, sigma: number, half: number}}
 *
 * @example blurPlan(4) // {halvings: 0, sigma: 4, half: 12}
 * @example blurPlan(48) // {halvings: 2, sigma: 12, half: 36}
 * @example blurPlan(0) // {halvings: 0, sigma: 0, half: 0}
 */
export function blurPlan(sigma) {
  if (sigma <= 0) return {halvings: 0, sigma: 0, half: 0};
  const halvings = sigma <= BLUR_MAX_DIRECT_SIGMA ? 0 : Math.ceil(Math.log2(sigma / BLUR_MAX_DIRECT_SIGMA));
  const reduced = sigma / 2 ** halvings;
  return {halvings, sigma: reduced, half: Math.ceil(reduced * BLUR_TAP_SIGMAS)};
}

/**
 * Command (GPU). Gaussian blur of a premultiplied texture. Returns a new target; `source` is left alone.
 *
 * @param {import("./gl/gpu.js").Gpu} gpu
 * @param {object} source - Premultiplied half-float target
 * @param {number} w
 * @param {number} h
 * @param {number} sigma
 */
export function gaussianBlur(gpu, source, w, h, sigma) {
  const plan = blurPlan(sigma);
  if (!plan.half) { const copy = gpu.acquire(w, h); gpu.draw(COPY, copy, {uSource: source}); return copy; }
  let current = source, width = w, height = h;
  const owned = [];
  for (let i = 0; i < plan.halvings; i++) {
    width = Math.max(1, Math.ceil(width / 2)); height = Math.max(1, Math.ceil(height / 2));
    const next = gpu.acquire(width, height);
    gpu.draw(SCALE, next, {uSource: current, uSize: [width, height]});
    owned.push(next);
    current = next;
  }
  const horizontal = gpu.acquire(width, height), vertical = gpu.acquire(width, height);
  const pass = (from, to, dir) => gpu.draw(BLUR, to, {uSource: from, uDir: dir, uSigma: plan.sigma, uHalf: {int: plan.half}, uSize: {ints: [width, height]}});
  pass(current, horizontal, [1, 0]);
  pass(horizontal, vertical, [0, 1]);
  gpu.release(horizontal);
  owned.forEach(target => gpu.release(target));
  if (plan.halvings === 0) return vertical;
  const full = gpu.acquire(w, h);
  gpu.draw(SCALE, full, {uSource: vertical, uSize: [w, h]});
  gpu.release(vertical);
  return full;
}

/** The map choices of the displacement filter that need no layer. */
export const DISPLACE_MAPS = [{value: "noise", label: "Noise"}, {value: "waves", label: "Waves"}, {value: "ripples", label: "Ripples"}, {value: "swirl", label: "Swirl"}];

/** Every dialog filter and the two quick ones, in menu order. */
export const FILTERS = {
  gaussianBlur: {
    label: "Gaussian blur", icon: "mdi:blur",
    params: [{key: "radius", label: "Radius", type: "number", min: 0, max: 400, step: 0.5, default: 6, unit: " px"}],
    apply({gpu, source, w, h, params}) { return gaussianBlur(gpu, source, w, h, params.radius); },
  },
  sharpen: {
    label: "Sharpen", icon: "mdi:triangle-outline",
    params: [{key: "amount", label: "Amount", type: "number", min: 0, max: 500, step: 1, default: 100, unit: "%"}, {key: "radius", label: "Radius", type: "number", min: 0.5, max: 100, step: 0.5, default: 1.5, unit: " px"},
      {key: "threshold", label: "Threshold", type: "number", min: 0, max: 50, step: 1, default: 0}],
    apply({gpu, source, w, h, params}) {
      const blurred = gaussianBlur(gpu, source, w, h, params.radius);
      const out = gpu.acquire(w, h);
      gpu.draw(SHARPEN, out, {uSource: source, uBlurred: blurred, uAmount: params.amount / 100, uThreshold: params.threshold / 255});
      gpu.release(blurred);
      return out;
    },
  },
  noise: {
    label: "Add noise", icon: "mdi:grain",
    params: [{key: "amount", label: "Amount", type: "number", min: 0, max: 100, step: 1, default: 12, unit: "%"}, {key: "mono", label: "Monochrome", type: "toggle", default: false},
      {key: "gaussian", label: "Gaussian", type: "toggle", default: true}, {key: "seed", label: "Seed", type: "number", min: 0, max: 99, step: 1, default: 1}],
    apply({gpu, source, w, h, params}) {
      const out = gpu.acquire(w, h);
      gpu.draw(NOISE, out, {uSource: source, uAmount: params.amount / 100, uMono: params.mono ? 1 : 0, uGauss: params.gaussian ? 1 : 0, uSeed: params.seed});
      return out;
    },
  },
  pixelate: {
    label: "Pixelate", icon: "mdi:dots-grid",
    params: [{key: "cell", label: "Cell size", type: "number", min: 2, max: 200, step: 1, default: 12, unit: " px"}],
    apply({gpu, source, w, h, params}) {
      const out = gpu.acquire(w, h);
      gpu.draw(PIXELATE, out, {uSource: source, uCell: params.cell, uSize: [w, h]});
      return out;
    },
  },
  emboss: {
    label: "Emboss", icon: "mdi:image-filter-black-white",
    params: [{key: "angle", label: "Angle", type: "number", min: -180, max: 180, step: 1, default: 135, unit: "°"}, {key: "height", label: "Height", type: "number", min: 1, max: 20, step: 1, default: 3, unit: " px"},
      {key: "amount", label: "Amount", type: "number", min: 0, max: 500, step: 5, default: 100, unit: "%"}],
    apply({gpu, source, w, h, params}) {
      const out = gpu.acquire(w, h);
      const a = params.angle * Math.PI / 180;
      gpu.draw(EMBOSS, out, {uSource: source, uSize: {ints: [w, h]}, uDir: [Math.round(Math.cos(a) * params.height), Math.round(-Math.sin(a) * params.height)], uAmount: params.amount / 100});
      return out;
    },
  },
  displace: {
    label: "Displace", icon: "mdi:waves",
    params: [{key: "map", label: "Map", type: "choice", default: "waves", options: "maps"}, {key: "scaleX", label: "Horizontal", type: "number", min: -200, max: 200, step: 1, default: 20, unit: " px", below: true},
      {key: "scaleY", label: "Vertical", type: "number", min: -200, max: 200, step: 1, default: 20, unit: " px", below: true}, {key: "seed", label: "Seed", type: "number", min: 0, max: 99, step: 1, default: 3}],
    apply({gpu, source, w, h, params, aux}) {
      const out = gpu.acquire(w, h);
      const kind = DISPLACE_MAPS.findIndex(map => map.value === params.map);
      const layer = kind < 0 ? aux.mapLayer(params.map) : null;
      gpu.draw(DISPLACE, out, {uSource: source, uMap: layer?.texture ?? aux.empty, uMapMatrix: layer?.matrix ?? new Float32Array(9), uKind: {int: kind < 0 ? 4 : kind}, uScale: [params.scaleX, params.scaleY], uSize: [w, h], uSeed: params.seed});
      return out;
    },
  },
  invert: {label: "Invert", icon: "mdi:invert-colors", quick: true, params: [], apply({gpu, source, w, h}) { const out = gpu.acquire(w, h); gpu.draw(INVERT, out, {uSource: source}); return out; }},
  desaturate: {label: "Desaturate", icon: "mdi:water-off-outline", quick: true, params: [], apply({gpu, source, w, h}) { const out = gpu.acquire(w, h); gpu.draw(DESATURATE, out, {uSource: source}); return out; }},
};

/**
 * Pure function. The parameter values of a filter at its defaults.
 *
 * @example defaultParams({params: [{key: "radius", default: 6}, {key: "mono", default: false}]}) // {radius: 6, mono: false}
 */
export function defaultParams(filter) {
  return Object.fromEntries(filter.params.map(param => [param.key, param.default]));
}

export {UNPREMULTIPLY, PREMULTIPLY, BLEND_SELECTION};
