// Effect registry: what the inspector shows (metadata) and what the compositor runs (GLSL). Every effect is one or more
// full-frame GPU passes over the clip's layer (or, for an adjustment clip, over everything below it).
//
// Param spec: {key, label, kind, default, min, max, step, unit, options}
//   kind "number": a slider/scrubber; animatable.        kind "color": [r, g, b] in 0..1; animatable.
//   kind "wheel": [r, g, b] offset, shown as a colour wheel plus a master slider (key + "Y" holds the master); animatable.
//   kind "bool": a toggle; not animatable.                kind "select": one of options [{value, label}]; not animatable.
//   kind "curves": {master, r, g, b}, each a sorted list of [x, y] points in 0..1; not animatable.
//
// SHADER CONTRACT (engine/renderer.js builds the program around `glsl`):
//   `glsl` defines `vec4 effect(vec2 uv)` returning premultiplied RGBA. uv is 0..1 over the layer (y up): effects run in
//   layer space, before the transform, at output density (so a vignette hugs a picture-in-picture); for an adjustment
//   clip the "layer" is the whole frame composited so far.
//   Available: `vec4 src(vec2 uv)` (the layer so far, premultiplied, edges clamped), uniform vec2 uResolution (output
//   pixels), float uPx (output pixels per project pixel), float uTime (seconds from the clip's start), the helpers of
//   gl/core.js GLSL_HELPERS (luma, unpremultiply, premultiply, rgbToYcc, yccToRgb, hueRotate, hash12, hash22), and one
//   uniform per param, declared by the compositor: u_<key> is float (number, bool 0/1, select = option index), vec3
//   (color, wheel) or sampler2D (curves: a 256×1 LUT, see curveLut). Params with unit "px" are in project pixels and
//   arrive already multiplied by uPx, so a half-size preview looks like the export.
//   `pipeline` marks multi-pass effects the compositor runs itself: "blur" (separable gaussian, sigma = radius / 2) and
//   "glow" (`glsl` extracts the highlights, they are blurred by `radius`, then `combineGlsl` defines
//   `vec4 combine(vec2 uv)` with `uniform sampler2D uBlurred` available).

const IDENTITY_CURVE = [[0, 0], [1, 1]];

export const EFFECTS = [
  {type: "grade", name: "Colour grade", icon: "mdi:palette", params: [
    {key: "lift", label: "Lift", kind: "wheel", default: [0, 0, 0]},
    {key: "liftY", label: "Lift master", kind: "number", default: 0, min: -0.5, max: 0.5, step: 0.005},
    {key: "gamma", label: "Gamma", kind: "wheel", default: [0, 0, 0]},
    {key: "gammaY", label: "Gamma master", kind: "number", default: 0, min: -0.5, max: 0.5, step: 0.005},
    {key: "gain", label: "Gain", kind: "wheel", default: [0, 0, 0]},
    {key: "gainY", label: "Gain master", kind: "number", default: 0, min: -0.5, max: 0.5, step: 0.005},
    {key: "offset", label: "Offset", kind: "wheel", default: [0, 0, 0]},
    {key: "exposure", label: "Exposure", kind: "number", default: 0, min: -4, max: 4, step: 0.01, unit: "EV"},
    {key: "contrast", label: "Contrast", kind: "number", default: 1, min: 0, max: 2, step: 0.01},
    {key: "pivot", label: "Pivot", kind: "number", default: 0.435, min: 0, max: 1, step: 0.005},
    {key: "saturation", label: "Saturation", kind: "number", default: 1, min: 0, max: 2, step: 0.01},
    {key: "temperature", label: "Temperature", kind: "number", default: 0, min: -1, max: 1, step: 0.01},
    {key: "tint", label: "Tint", kind: "number", default: 0, min: -1, max: 1, step: 0.01},
    {key: "hue", label: "Hue", kind: "number", default: 0, min: -180, max: 180, step: 1, unit: "°"},
  ], glsl: /* glsl */ `
const float TEMPERATURE_SWING = 0.22;  // ±1 shifts red/blue by 22%: about a ±2000 K white-balance move
const float TINT_SWING = 0.18;         // ±1 shifts green against magenta by 18%
const float GAMMA_RANGE = 2.0;         // gamma ±0.5 maps to exponents 2^∓1: midtones from 0.5 to about 0.71 or 0.25
vec4 effect(vec2 uv) {
  vec4 c = unpremultiply(src(uv));
  vec3 x = c.rgb * exp2(u_exposure);
  x *= vec3(1.0 + TEMPERATURE_SWING * u_temperature + 0.5 * TINT_SWING * u_tint, 1.0 - TINT_SWING * u_tint,
            1.0 - TEMPERATURE_SWING * u_temperature + 0.5 * TINT_SWING * u_tint);
  vec3 lift = u_lift + u_liftY, gain = 1.0 + u_gain + u_gainY, gamma = u_gamma + u_gammaY;
  x = gain * (x + lift * (1.0 - x));
  x = pow(max(x, 0.0), exp2(-GAMMA_RANGE * gamma));
  x += u_offset;
  x = (x - u_pivot) * u_contrast + u_pivot;
  x = mix(vec3(luma(x)), x, u_saturation);
  x = hueRotate(x, u_hue);
  return premultiply(vec4(max(x, 0.0), c.a));
}`},
  {type: "curves", name: "Curves", icon: "mdi:chart-bell-curve-cumulative", params: [
    {key: "curves", label: "Curves", kind: "curves", default: {master: IDENTITY_CURVE, r: IDENTITY_CURVE, g: IDENTITY_CURVE, b: IDENTITY_CURVE}},
  ], glsl: /* glsl */ `
vec4 effect(vec2 uv) {
  vec4 c = unpremultiply(src(uv));
  vec3 coord = (clamp(c.rgb, 0.0, 1.0) * 255.0 + 0.5) / 256.0;  // texel centres of the 256-entry LUT
  vec3 x = vec3(texture(u_curves, vec2(coord.r, 0.5)).r, texture(u_curves, vec2(coord.g, 0.5)).g, texture(u_curves, vec2(coord.b, 0.5)).b);
  return premultiply(vec4(x, c.a));
}`},
  {type: "blur", name: "Blur", icon: "mdi:blur", pipeline: "blur", params: [
    {key: "radius", label: "Radius", kind: "number", default: 12, min: 0, max: 200, step: 0.5, unit: "px"},
  ]},
  {type: "glow", name: "Glow", icon: "mdi:white-balance-sunny", pipeline: "glow", params: [
    {key: "threshold", label: "Threshold", kind: "number", default: 0.6, min: 0, max: 1, step: 0.01},
    {key: "radius", label: "Radius", kind: "number", default: 30, min: 0, max: 200, step: 0.5, unit: "px"},
    {key: "intensity", label: "Intensity", kind: "number", default: 1, min: 0, max: 5, step: 0.01},
    {key: "tint", label: "Tint", kind: "color", default: [1, 1, 1]},
  ], glsl: /* glsl */ `
const float GLOW_KNEE = 0.15;  // highlights fade in over this luma span above the threshold (no hard cut-out edges)
vec4 effect(vec2 uv) {
  vec4 c = src(uv);
  float l = luma(c.rgb / max(c.a, 1e-5));
  return c * smoothstep(u_threshold, u_threshold + GLOW_KNEE, l);
}`, combineGlsl: /* glsl */ `
vec4 combine(vec2 uv) {
  vec4 c = src(uv);
  vec3 glow = texture(uBlurred, uv).rgb * u_tint * u_intensity;
  // screen the glow on (add it, less where the picture is already bright): highlights bloom without clipping to a flat
  // white blob; alpha unchanged, so around a layer the glow adds light onto whatever lies below (premultiplied add)
  return vec4(c.rgb + glow * (1.0 - clamp(c.rgb, 0.0, 1.0)), c.a);
}`},
  {type: "chromakey", name: "Chroma key", icon: "mdi:image-filter-center-focus-weak", params: [
    {key: "keyColor", label: "Key colour", kind: "color", default: [0, 1, 0]},
    {key: "similarity", label: "Similarity", kind: "number", default: 0.32, min: 0, max: 1, step: 0.005},
    {key: "smoothness", label: "Smoothness", kind: "number", default: 0.08, min: 0, max: 0.5, step: 0.005},
    {key: "spill", label: "Spill", kind: "number", default: 0.6, min: 0, max: 1, step: 0.01},
    {key: "matte", label: "Show matte", kind: "bool", default: false},
  ], glsl: /* glsl */ `
vec4 effect(vec2 uv) {
  vec4 c = unpremultiply(src(uv));
  vec3 p = rgbToYcc(c.rgb), k = rgbToYcc(u_keyColor);
  float keyChroma = max(length(k.yz), 1e-3);
  // chroma distance in the CbCr plane, in units of the key's own chroma: 0 = the key colour, 1 = as far as grey is
  float d = distance(p.yz, k.yz) / keyChroma;
  float alpha = smoothstep(u_similarity, u_similarity + u_smoothness, d);
  // spill: remove the part of the chroma that points toward the key (green fringes turn neutral, luma is kept)
  vec2 dir = k.yz / keyChroma;
  p.yz -= dir * max(dot(p.yz, dir), 0.0) * u_spill;
  if (u_matte > 0.5) return vec4(vec3(alpha * c.a), 1.0);
  return premultiply(vec4(clamp(yccToRgb(p), 0.0, 1.0), c.a * alpha));
}`},
  {type: "vignette", name: "Vignette", icon: "mdi:vignette", params: [
    {key: "amount", label: "Amount", kind: "number", default: 0.5, min: 0, max: 1, step: 0.01},
    {key: "radius", label: "Radius", kind: "number", default: 0.75, min: 0, max: 1.5, step: 0.01},
    {key: "softness", label: "Softness", kind: "number", default: 0.45, min: 0.01, max: 1, step: 0.01},  // floor: softness 0 makes smoothstep's two edges equal, which GLSL leaves undefined
    {key: "color", label: "Colour", kind: "color", default: [0, 0, 0]},
  ], glsl: /* glsl */ `
vec4 effect(vec2 uv) {
  vec4 c = src(uv);
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
  float d = length((uv - 0.5) * aspect) / length(0.5 * aspect);  // 0 at the centre, 1 at the corners
  float v = smoothstep(u_radius - u_softness, u_radius + u_softness, d) * u_amount;
  return vec4(mix(c.rgb, u_color * c.a, v), c.a);
}`},
  {type: "sharpen", name: "Sharpen", icon: "mdi:details", params: [
    {key: "amount", label: "Amount", kind: "number", default: 0.6, min: 0, max: 3, step: 0.01},
  ], glsl: /* glsl */ `
const float SHARPEN_RADIUS = 1.5;  // project pixels: the unsharp mask's blur, fine enough for detail, wide enough to see
vec4 effect(vec2 uv) {
  vec2 o = SHARPEN_RADIUS * uPx / uResolution;
  vec4 c = src(uv);
  vec4 blurred = (src(uv + vec2(o.x, 0.0)) + src(uv - vec2(o.x, 0.0)) + src(uv + vec2(0.0, o.y)) + src(uv - vec2(0.0, o.y))) * 0.125
               + (src(uv + o) + src(uv - o) + src(uv + vec2(o.x, -o.y)) + src(uv + vec2(-o.x, o.y))) * 0.0625 + c * 0.25;
  vec4 s = c + (c - blurred) * u_amount;
  return vec4(clamp(s.rgb, 0.0, max(s.a, 0.0)), clamp(s.a, 0.0, 1.0));
}`},
  {type: "hsl", name: "Hue and saturation", icon: "mdi:invert-colors", params: [
    {key: "hue", label: "Hue", kind: "number", default: 0, min: -180, max: 180, step: 1, unit: "°"},
    {key: "saturation", label: "Saturation", kind: "number", default: 1, min: 0, max: 3, step: 0.01},
    {key: "lightness", label: "Lightness", kind: "number", default: 0, min: -1, max: 1, step: 0.01},
  ], glsl: /* glsl */ `
vec4 effect(vec2 uv) {
  vec4 c = unpremultiply(src(uv));
  vec3 x = hueRotate(c.rgb, u_hue);
  x = max(mix(vec3(luma(x)), x, u_saturation), 0.0);
  x = u_lightness > 0.0 ? mix(x, vec3(1.0), u_lightness) : x * (1.0 + u_lightness);
  return premultiply(vec4(x, c.a));
}`},
  {type: "pixelate", name: "Pixelate", icon: "mdi:grid", params: [
    {key: "size", label: "Cell size", kind: "number", default: 16, min: 1, max: 200, step: 1, unit: "px"},
  ], glsl: /* glsl */ `
vec4 effect(vec2 uv) {
  float cell = max(u_size, 1.0);  // cells under one output pixel are the unpixelated image (and 0 would divide by zero)
  vec2 p = uv * uResolution - 0.5 * uResolution;  // cells line up on the frame centre
  vec2 corner = floor(p / cell) * cell + 0.5 * uResolution;
  vec4 sum = vec4(0.0);  // 4 taps per cell: an average colour, not one aliased sample
  for (int i = 0; i < 4; i++) sum += src((corner + cell * (vec2(i % 2, i / 2) * 0.5 + 0.25)) / uResolution);
  return sum * 0.25;
}`},
  {type: "grain", name: "Film grain", icon: "mdi:dots-hexagon", params: [
    {key: "amount", label: "Amount", kind: "number", default: 0.12, min: 0, max: 1, step: 0.005},
    {key: "size", label: "Size", kind: "number", default: 1.5, min: 0.5, max: 8, step: 0.1, unit: "px"},  // floor: under half a pixel every pixel already gets its own grain, so smaller looks the same
  ], glsl: /* glsl */ `
const float GRAIN_FPS = 24.0;  // the grain pattern changes at film rate, whatever the project rate
float grainNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
vec4 effect(vec2 uv) {
  vec4 c = src(uv);
  vec2 p = gl_FragCoord.xy / max(u_size, 0.25) + floor(uTime * GRAIN_FPS) * vec2(37.1, 17.7);
  float n = (grainNoise(p) + grainNoise(p * 1.93 + 11.0) - 1.0);  // two octaves: roughly gaussian, centred on 0
  float l = luma(c.rgb / max(c.a, 1e-5));
  float response = 0.35 + 2.6 * l * (1.0 - l);  // film grain shows most in the midtones
  return vec4(max(c.rgb + n * u_amount * response * c.a, 0.0), c.a);
}`},
  {type: "aberration", name: "Chromatic aberration", icon: "mdi:looks", params: [
    {key: "amount", label: "Amount", kind: "number", default: 6, min: 0, max: 60, step: 0.1, unit: "px"},
  ], glsl: /* glsl */ `
const int ABERRATION_TAPS = 9;  // samples across the spectrum: a smooth rainbow fringe instead of three hard copies
vec4 effect(vec2 uv) {
  vec2 offset = (uv - 0.5) * 2.0 * u_amount / uResolution;  // radial: none at the centre, "amount" pixels at the sides
  vec4 sum = vec4(0.0); vec3 weights = vec3(0.0);
  for (int i = 0; i < ABERRATION_TAPS; i++) {
    float s = float(i) / float(ABERRATION_TAPS - 1);
    vec3 w = clamp(vec3(1.0 - 2.0 * s, 1.0 - abs(2.0 * s - 1.0), 2.0 * s - 1.0), 0.0, 1.0);
    vec4 t = src(uv + offset * (s - 0.5) * 2.0);
    sum += vec4(t.rgb * w, t.a * (w.r + w.g + w.b) / 3.0);
    weights += w;
  }
  return vec4(sum.rgb / weights, sum.a / ((weights.r + weights.g + weights.b) / 3.0));
}`},
  {type: "wave", name: "Wave warp", icon: "mdi:waves", params: [
    {key: "amplitude", label: "Amplitude", kind: "number", default: 12, min: 0, max: 200, step: 0.5, unit: "px"},
    {key: "frequency", label: "Frequency", kind: "number", default: 4, min: 0, max: 40, step: 0.1},
    {key: "speed", label: "Speed", kind: "number", default: 1, min: -10, max: 10, step: 0.05},
  ], glsl: /* glsl */ `
const float TAU = 6.28318530718;
vec4 effect(vec2 uv) {
  float phase = (uv.y * u_frequency + uTime * u_speed) * TAU;  // frequency = waves down the frame height; speed = cycles per second
  vec2 offset = vec2(sin(phase), 0.25 * sin(phase * 0.5 + uv.x * TAU)) * u_amplitude / uResolution;
  return src(uv + offset);
}`},
  {type: "letterbox", name: "Letterbox", icon: "mdi:aspect-ratio", params: [
    {key: "aspect", label: "Aspect", kind: "number", default: 2.39, min: 0, max: 4, step: 0.01},  // under the frame's aspect the bars go to the sides; 0 is all bars
    {key: "color", label: "Colour", kind: "color", default: [0, 0, 0]},
  ], glsl: /* glsl */ `
vec4 effect(vec2 uv) {
  vec4 c = src(uv);
  vec2 p = uv * uResolution, half_ = 0.5 * uResolution;
  float frameAspect = uResolution.x / uResolution.y;
  // half the visible picture in pixels: bars top and bottom for wider aspects, at the sides (pillarbox) for narrower ones
  vec2 open = u_aspect >= frameAspect ? vec2(half_.x, half_.x / u_aspect) : vec2(half_.y * u_aspect, half_.y);
  vec2 inside = clamp(open - abs(p - half_) + 0.5, 0.0, 1.0);  // one-pixel anti-aliased bar edges
  return mix(vec4(u_color, 1.0), c, inside.x * inside.y);
}`},
];

/**
 * Pure function. The registry entry of an effect type.
 *
 * @param {string} type
 * @returns {object}
 *
 * @example effectSpec("blur").name // "Blur"
 */
export function effectSpec(type) {
  const spec = EFFECTS.find(entry => entry.type === type);
  if (!spec) throw new Error(`Unknown effect type "${type}"`);
  return spec;
}

/**
 * Pure function. Samples a curve through control points with a monotone cubic spline (Fritsch–Carlson): smooth, and
 * never overshoots between points, so a curve drawn through rising points never dips. Outside the first and last
 * point the curve holds their values. The inspector draws curves with it; the compositor bakes LUTs with it.
 *
 * @param {number[][]} points - [[x, y], ...] in 0..1, sorted by x
 * @param {number} size - Number of samples, at x = i / (size - 1)
 * @returns {Float32Array} size values
 *
 * @example Array.from(curveLut([[0, 0], [1, 1]], 5)) // [0, 0.25, 0.5, 0.75, 1]
 * @example curveLut([[0, 0], [0.5, 0.8], [1, 1]], 3)[1] // ≈ 0.8 (passes through the points)
 * @example curveLut([[0.25, 0.1], [0.75, 0.9]], 5)[0] // ≈ 0.1 (held before the first point)
 */
export function curveLut(points, size) {
  const out = new Float32Array(size);
  const n = points.length;
  if (n === 0) { for (let i = 0; i < size; i++) out[i] = i / (size - 1); return out; }
  if (n === 1) return out.fill(points[0][1]);
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const slopes = [];  // secant slope of each segment; zero-width segments count as flat
  for (let k = 0; k < n - 1; k++) slopes.push(xs[k + 1] > xs[k] ? (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]) : 0);
  const tangents = xs.map((_, k) => k === 0 ? slopes[0] : k === n - 1 ? slopes[n - 2]
    : slopes[k - 1] * slopes[k] <= 0 ? 0 : (slopes[k - 1] + slopes[k]) / 2);
  for (let k = 0; k < n - 1; k++) {
    if (slopes[k] === 0) { tangents[k] = 0; tangents[k + 1] = 0; continue; }
    const a = tangents[k] / slopes[k], b = tangents[k + 1] / slopes[k];
    const length = Math.hypot(a, b);
    if (length > 3) { tangents[k] = 3 * a / length * slopes[k]; tangents[k + 1] = 3 * b / length * slopes[k]; }
  }
  let k = 0;
  for (let i = 0; i < size; i++) {
    const x = i / (size - 1);
    if (x <= xs[0]) { out[i] = ys[0]; continue; }
    if (x >= xs[n - 1]) { out[i] = ys[n - 1]; continue; }
    while (x > xs[k + 1]) k++;
    const h = xs[k + 1] - xs[k], s = (x - xs[k]) / h;
    const h00 = (1 + 2 * s) * (1 - s) ** 2, h10 = s * (1 - s) ** 2, h01 = s * s * (3 - 2 * s), h11 = s * s * (s - 1);
    out[i] = h00 * ys[k] + h10 * h * tangents[k] + h01 * ys[k + 1] + h11 * h * tangents[k + 1];
  }
  return out;
}

/**
 * Pure function. The RGBA float data of a curves LUT (size × 1): each channel is its own curve applied after the master.
 *
 * @param {{master: number[][], r: number[][], g: number[][], b: number[][]}} curves
 * @param {number} size
 * @returns {Float32Array} size * 4 floats (r, g, b, 1 per entry)
 *
 * @example curvesLutData({master: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 1], [1, 0]]}, 2) // [0, 0, 1, 1, 1, 1, 0, 1]
 */
export function curvesLutData(curves, size) {
  const master = curveLut(curves.master, size);
  const channels = [curves.r, curves.g, curves.b].map(points => curveLut(points, size));
  const sample = (lut, x) => {  // linear lookup of a LUT at x in 0..1
    const position = Math.min(Math.max(x, 0), 1) * (size - 1), i = Math.min(Math.floor(position), size - 2), f = position - i;
    return lut[i] + (lut[i + 1] - lut[i]) * f;
  };
  const data = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = sample(channels[c], master[i]);
    data[i * 4 + 3] = 1;
  }
  return data;
}
