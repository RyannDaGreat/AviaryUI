// Non-destructive adjustment layers. Each type gives:
//   label, icon (mdi name), defaults() → params,
//   controls: [{key, label, min, max, step, group?}] — sliders the Properties panel shows (types with `editor` draw their own),
//   editor?: "levels" | "curves" (a custom editor component in ui/properties/),
//   glsl: uniform declarations plus `vec3 adjust(vec3 c)` (straight RGB in 0..1, returns adjusted RGB),
//   uniforms(params) → {uniformName: value} (number → float, [x, y(, z, w)] → vec, {int: n} → int),
//   lut(params) (optional) → Uint8Array(256 * 4), bound as `uniform sampler2D uLut` (a 256×1 RGBA table; sample at
//   (v * 255 + 0.5) / 256).
// The compositor compiles one program per type and mixes the result into the backdrop by mask × opacity.

const LEVELS = 256;  // entries in a lookup table: one per 8-bit value

/** GLSL for tables: each channel looks its value up in the 256×1 table `uLut` (red column for red, and so on). */
const LUT_GLSL = `
vec3 adjust(vec3 c) {
  vec2 at = (c.rg * 255.0 + 0.5) / 256.0;
  float b = (c.b * 255.0 + 0.5) / 256.0;
  return vec3(texture(uLut, vec2(at.x, 0.5)).r, texture(uLut, vec2(at.y, 0.5)).g, texture(uLut, vec2(b, 0.5)).b);
}`;

/** GLSL colour space helpers shared by the hue and black-and-white types. */
const HSL_GLSL = `
vec3 rgb2hsl(vec3 c) {
  float mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b), l = (mx + mn) * 0.5, d = mx - mn;
  if (d < 1e-6) return vec3(0.0, 0.0, l);
  float s = d / (1.0 - abs(2.0 * l - 1.0));
  float h = mx == c.r ? mod((c.g - c.b) / d, 6.0) : mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}
vec3 hsl2rgb(vec3 hsl) {
  float c = (1.0 - abs(2.0 * hsl.z - 1.0)) * hsl.y;
  vec3 k = clamp(abs(mod(hsl.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return hsl.z - c * 0.5 + c * k;
}`;

/**
 * Pure function. A 256-entry table (0..255) for a curve through control points, by monotone cubic interpolation
 * (Fritsch-Carlson), so the curve never overshoots between points. Points are [input, output] in 0..255.
 *
 * @param {number[][]} points - At least two points; any order
 * @returns {Uint8Array}
 *
 * @example curveTable([[0, 0], [255, 255]])[100] // 100
 * @example curveTable([[0, 0], [128, 200], [255, 255]])[128] // 200
 * @example curveTable([[0, 255], [255, 0]])[0] // 255
 */
export function curveTable(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0]);
  const n = pts.length;
  const dx = [], slope = [];
  for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0] || 1e-6); slope.push((pts[i + 1][1] - pts[i][1]) / dx[i]); }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i++) tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  tangent.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { tangent[i] = tangent[i + 1] = 0; continue; }
    const a = tangent[i] / slope[i], b = tangent[i + 1] / slope[i], h = Math.hypot(a, b);
    if (h > 3) { tangent[i] = 3 * a / h * slope[i]; tangent[i + 1] = 3 * b / h * slope[i]; }
  }
  const table = new Uint8Array(LEVELS);
  let seg = 0;
  for (let x = 0; x < LEVELS; x++) {
    if (x <= pts[0][0]) { table[x] = Math.round(Math.min(255, Math.max(0, pts[0][1]))); continue; }
    if (x >= pts[n - 1][0]) { table[x] = Math.round(Math.min(255, Math.max(0, pts[n - 1][1]))); continue; }
    while (seg < n - 2 && x > pts[seg + 1][0]) seg++;
    const t = (x - pts[seg][0]) / dx[seg], t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * pts[seg][1] + (t3 - 2 * t2 + t) * dx[seg] * tangent[seg] + (-2 * t3 + 3 * t2) * pts[seg + 1][1] + (t3 - t2) * dx[seg] * tangent[seg + 1];
    table[x] = Math.round(Math.min(255, Math.max(0, y)));
  }
  return table;
}

/**
 * Pure function. A 256-entry table for a levels adjustment: input black and white points, gamma, output range.
 *
 * @param {{inBlack:number, inWhite:number, gamma:number, outBlack:number, outWhite:number}} p
 * @returns {Uint8Array}
 *
 * @example levelsTable({inBlack: 0, inWhite: 255, gamma: 1, outBlack: 0, outWhite: 255})[77] // 77
 * @example levelsTable({inBlack: 50, inWhite: 150, gamma: 1, outBlack: 0, outWhite: 255})[100] // 128
 * @example levelsTable({inBlack: 0, inWhite: 255, gamma: 2, outBlack: 0, outWhite: 255})[64] // 128
 */
export function levelsTable({inBlack, inWhite, gamma, outBlack, outWhite}) {
  const table = new Uint8Array(LEVELS);
  const span = Math.max(1, inWhite - inBlack);
  for (let v = 0; v < LEVELS; v++) {
    const t = Math.min(1, Math.max(0, (v - inBlack) / span)) ** (1 / Math.max(0.01, gamma));  // gamma 0 has no reciprocal (and 1 ** Infinity is NaN): the slider's smallest step stands in
    table[v] = Math.round(outBlack + t * (outWhite - outBlack));
  }
  return table;
}

/**
 * Pure function. The RGBA lookup image for per-channel tables: each colour channel goes through its own table, then the
 * composite (master) table. The master table is the "RGB" channel of levels and curves.
 *
 * @param {Uint8Array} master
 * @param {Uint8Array} red
 * @param {Uint8Array} green
 * @param {Uint8Array} blue
 * @returns {Uint8Array} 256 × RGBA
 *
 * @example channelLut(curveTable([[0, 0], [255, 255]]), ...[0, 1, 2].map(() => curveTable([[0, 0], [255, 255]])))[4 * 9] // 9
 */
export function channelLut(master, red, green, blue) {
  const out = new Uint8Array(LEVELS * 4);
  for (let v = 0; v < LEVELS; v++) {
    out[v * 4] = master[red[v]];
    out[v * 4 + 1] = master[green[v]];
    out[v * 4 + 2] = master[blue[v]];
    out[v * 4 + 3] = 255;
  }
  return out;
}

const CHANNEL_KEYS = ["rgb", "r", "g", "b"];  // the master table and the three colour channels

const levelsDefaults = () => ({inBlack: 0, inWhite: 255, gamma: 1, outBlack: 0, outWhite: 255});
const curveDefaults = () => [[0, 0], [255, 255]];

// Slider ends: brightness ±150 and lightness ±100 turn every pixel white or black, saturation -100 is grey, hue is a
// circle, contrast -100 is flat grey and +100 is nearly a threshold (past about 101 the formula divides by zero, hence its
// 0.99 factor). Ends that are not one of these (more saturation, colour balance, black & white weights) take typed values
// past them: beyond / below on the control.
/** Every adjustment type, in menu order. */
export const ADJUSTMENTS = {
  brightnessContrast: {
    label: "Brightness/Contrast",
    icon: "mdi:brightness-6",
    defaults: () => ({brightness: 0, contrast: 0}),
    controls: [{key: "brightness", label: "Brightness", min: -150, max: 150, step: 1}, {key: "contrast", label: "Contrast", min: -100, max: 100, step: 1}],
    glsl: `
uniform float uBrightness;
uniform float uContrast;
vec3 adjust(vec3 c) {
  c = c + uBrightness;
  float k = uContrast >= 0.0 ? 1.0 / max(1.0 - uContrast, 1e-3) : 1.0 + uContrast;
  return clamp((c - 0.5) * k + 0.5, 0.0, 1.0);
}`,
    uniforms: p => ({uBrightness: p.brightness / 150, uContrast: p.contrast / 100 * 0.99}),
  },
  levels: {
    label: "Levels",
    icon: "mdi:chart-histogram",
    editor: "levels",
    defaults: () => ({channel: "rgb", rgb: levelsDefaults(), r: levelsDefaults(), g: levelsDefaults(), b: levelsDefaults()}),
    glsl: LUT_GLSL,
    uniforms: () => ({}),
    lut: p => channelLut(levelsTable(p.rgb), levelsTable(p.r), levelsTable(p.g), levelsTable(p.b)),
  },
  curves: {
    label: "Curves",
    icon: "mdi:chart-bell-curve-cumulative",
    editor: "curves",
    defaults: () => ({channel: "rgb", rgb: curveDefaults(), r: curveDefaults(), g: curveDefaults(), b: curveDefaults()}),
    glsl: LUT_GLSL,
    uniforms: () => ({}),
    lut: p => channelLut(curveTable(p.rgb), curveTable(p.r), curveTable(p.g), curveTable(p.b)),
  },
  hueSaturation: {
    label: "Hue/Saturation",
    icon: "mdi:palette-swatch-variant",
    defaults: () => ({hue: 0, saturation: 0, lightness: 0}),
    controls: [{key: "hue", label: "Hue", min: -180, max: 180, step: 1}, {key: "saturation", label: "Saturation", min: -100, max: 100, step: 1, beyond: true}, {key: "lightness", label: "Lightness", min: -100, max: 100, step: 1}],
    glsl: `
uniform float uHue;
uniform float uSaturation;
uniform float uLightness;
${HSL_GLSL}
vec3 adjust(vec3 c) {
  vec3 hsl = rgb2hsl(c);
  hsl.x = fract(hsl.x + uHue);
  hsl.y = clamp(uSaturation >= 0.0 ? hsl.y * (1.0 + uSaturation * 2.0) : hsl.y * (1.0 + uSaturation), 0.0, 1.0);
  vec3 rgb = hsl2rgb(hsl);
  return uLightness >= 0.0 ? mix(rgb, vec3(1.0), uLightness) : mix(rgb, vec3(0.0), -uLightness);
}`,
    uniforms: p => ({uHue: p.hue / 360, uSaturation: p.saturation / 100, uLightness: p.lightness / 100}),
  },
  colorBalance: {
    label: "Color Balance",
    icon: "mdi:scale-balance",
    defaults: () => ({shCR: 0, shMG: 0, shYB: 0, miCR: 0, miMG: 0, miYB: 0, hiCR: 0, hiMG: 0, hiYB: 0, keepLuminosity: 1}),
    controls: [
      {group: "Shadows", key: "shCR", label: "Cyan / Red", min: -100, max: 100, step: 1, beyond: true, below: true}, {group: "Shadows", key: "shMG", label: "Magenta / Green", min: -100, max: 100, step: 1, beyond: true, below: true}, {group: "Shadows", key: "shYB", label: "Yellow / Blue", min: -100, max: 100, step: 1, beyond: true, below: true},
      {group: "Midtones", key: "miCR", label: "Cyan / Red", min: -100, max: 100, step: 1, beyond: true, below: true}, {group: "Midtones", key: "miMG", label: "Magenta / Green", min: -100, max: 100, step: 1, beyond: true, below: true}, {group: "Midtones", key: "miYB", label: "Yellow / Blue", min: -100, max: 100, step: 1, beyond: true, below: true},
      {group: "Highlights", key: "hiCR", label: "Cyan / Red", min: -100, max: 100, step: 1, beyond: true, below: true}, {group: "Highlights", key: "hiMG", label: "Magenta / Green", min: -100, max: 100, step: 1, beyond: true, below: true}, {group: "Highlights", key: "hiYB", label: "Yellow / Blue", min: -100, max: 100, step: 1, beyond: true, below: true},
    ],
    toggles: [{key: "keepLuminosity", label: "Keep luminosity"}],
    glsl: `
uniform vec3 uShadows;
uniform vec3 uMidtones;
uniform vec3 uHighlights;
uniform float uKeepLum;
float lumOf(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 adjust(vec3 c) {
  float l = lumOf(c);
  const float a = 0.25, b = 0.333, scale = 0.7;
  float sh = clamp((l - b) / -a + 0.5, 0.0, 1.0) * scale;
  float mi = clamp((l - b) / a + 0.5, 0.0, 1.0) * clamp((l + b - 1.0) / -a + 0.5, 0.0, 1.0) * scale;
  float hi = clamp((l + b - 1.0) / a + 0.5, 0.0, 1.0) * scale;
  vec3 out3 = clamp(c + uShadows * sh + uMidtones * mi + uHighlights * hi, 0.0, 1.0);
  if (uKeepLum > 0.5) { float lo = lumOf(out3); out3 = clamp(out3 * (l / max(lo, 1e-4)), 0.0, 1.0); }
  return out3;
}`,
    uniforms: p => ({uShadows: [p.shCR / 100, p.shMG / 100, p.shYB / 100], uMidtones: [p.miCR / 100, p.miMG / 100, p.miYB / 100], uHighlights: [p.hiCR / 100, p.hiMG / 100, p.hiYB / 100], uKeepLum: p.keepLuminosity ? 1 : 0}),
  },
  blackWhite: {
    label: "Black & White",
    icon: "mdi:circle-half-full",
    defaults: () => ({reds: 40, yellows: 60, greens: 40, cyans: 60, blues: 20, magentas: 80, tint: 0, tintHue: 35, tintStrength: 25}),
    controls: [
      {key: "reds", label: "Reds", min: -200, max: 300, step: 1, beyond: true, below: true}, {key: "yellows", label: "Yellows", min: -200, max: 300, step: 1, beyond: true, below: true}, {key: "greens", label: "Greens", min: -200, max: 300, step: 1, beyond: true, below: true},
      {key: "cyans", label: "Cyans", min: -200, max: 300, step: 1, beyond: true, below: true}, {key: "blues", label: "Blues", min: -200, max: 300, step: 1, beyond: true, below: true}, {key: "magentas", label: "Magentas", min: -200, max: 300, step: 1, beyond: true, below: true},
      {group: "Tint", key: "tintHue", label: "Tint hue", min: 0, max: 360, step: 1}, {group: "Tint", key: "tintStrength", label: "Tint strength", min: 0, max: 100, step: 1},
    ],
    toggles: [{key: "tint", label: "Tint"}],
    glsl: `
uniform vec3 uWarm;  // weights of red, yellow, green
uniform vec3 uCool;  // weights of cyan, blue, magenta
uniform vec4 uTint;  // tint colour rgb and strength (0 = none)
${HSL_GLSL}
vec3 adjust(vec3 c) {
  float mx = max(max(c.r, c.g), c.b), mn = min(min(c.r, c.g), c.b), d = mx - mn;
  float h = rgb2hsl(c).x * 6.0;  // sector 0 red, 1 yellow, 2 green, 3 cyan, 4 blue, 5 magenta, 6 red again
  float w[7] = float[7](uWarm.x, uWarm.y, uWarm.z, uCool.x, uCool.y, uCool.z, uWarm.x);
  int i = int(floor(h));
  float weight = mix(w[i], w[i + 1], fract(h));
  float grey = clamp(mn + d * weight, 0.0, 1.0);
  vec3 tinted = grey * uTint.rgb / max(dot(uTint.rgb, vec3(0.299, 0.587, 0.114)), 1e-3);
  return mix(vec3(grey), clamp(tinted, 0.0, 1.0), uTint.a);
}`,
    uniforms: p => {
      const tint = hslToRgbUnit(p.tintHue / 360, 0.6, 0.55);
      return {uWarm: [p.reds / 100, p.yellows / 100, p.greens / 100], uCool: [p.cyans / 100, p.blues / 100, p.magentas / 100], uTint: [...tint, p.tint ? p.tintStrength / 100 : 0]};
    },
  },
};

/** Every adjustment type id, in menu order. */
export const ADJUSTMENT_IDS = Object.keys(ADJUSTMENTS);

/** Every channel key a table type edits: the master table first. */
export {CHANNEL_KEYS};

/**
 * Pure function. HSL (each 0..1) to [r, g, b] in 0..1.
 *
 * @example hslToRgbUnit(0, 1, 0.5) // [1, 0, 0]
 * @example hslToRgbUnit(1 / 3, 1, 0.5) // [0, 1, 0]
 */
export function hslToRgbUnit(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = n => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}

/**
 * Pure function. The adjustment type record, or a thrown error naming the unknown type.
 *
 * @example adjustmentType("brightnessContrast").label // "Brightness/Contrast"
 */
export function adjustmentType(type) {
  const found = ADJUSTMENTS[type];
  if (!found) throw new Error(`Unknown adjustment type "${type}"`);
  return found;
}
