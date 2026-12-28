// Gradients: the shapes (linear, radial, angle, reflected, diamond), the colour presets and the pixel renderer. The tool
// draws a gradient from point A to point B into a layer's pixels or mask.
import {hexToRgb} from "./color.js";

/** The gradient shapes, in menu order. */
export const GRADIENT_TYPES = [
  {value: "linear", label: "Linear", icon: "mdi:gradient-horizontal"},
  {value: "radial", label: "Radial", icon: "mdi:circle-slice-8"},
  {value: "angle", label: "Angle", icon: "mdi:rotate-360"},
  {value: "reflected", label: "Reflected", icon: "mdi:flip-horizontal"},
  {value: "diamond", label: "Diamond", icon: "mdi:rhombus-outline"},
];

/**
 * The colour presets. A stop is [position 0..1, colour]; the colour is "#rrggbb", "fg" or "bg" (the current colours), and
 * may end in an alpha as "#rrggbbaa"; "fg0" is the foreground fully transparent.
 */
export const GRADIENT_PRESETS = [
  {value: "fg-bg", label: "Foreground to background", stops: [[0, "fg"], [1, "bg"]]},
  {value: "fg-clear", label: "Foreground to transparent", stops: [[0, "fg"], [1, "fg0"]]},
  {value: "black-white", label: "Black to white", stops: [[0, "#000000"], [1, "#ffffff"]]},
  {value: "sunset", label: "Sunset", stops: [[0, "#1b1464"], [0.4, "#c2185b"], [0.75, "#ff7043"], [1, "#ffd54f"]]},
  {value: "ocean", label: "Ocean", stops: [[0, "#03123a"], [0.5, "#0077b6"], [1, "#90e0ef"]]},
  {value: "forest", label: "Forest", stops: [[0, "#0b2916"], [0.55, "#2d6a4f"], [1, "#d8f3dc"]]},
  {value: "rainbow", label: "Rainbow", stops: [[0, "#ff0054"], [0.2, "#ff9e00"], [0.4, "#e4ff1a"], [0.6, "#2ec27e"], [0.8, "#2e86de"], [1, "#9b5de5"]]},
  {value: "chrome", label: "Chrome", stops: [[0, "#f2f2f2"], [0.25, "#6b7280"], [0.5, "#f9fafb"], [0.75, "#4b5563"], [1, "#e5e7eb"]]},
  {value: "copper", label: "Copper", stops: [[0, "#4a1f0e"], [0.5, "#c9733a"], [1, "#ffe0b2"]]},
];

const TABLE_SIZE = 256;  // entries in a gradient's colour table

/**
 * Pure function. A preset's stops with real colours: {pos, r, g, b, a} (a in 0..1), the foreground and background filled in.
 *
 * @example resolveStops([[0, "fg"], [1, "bg"]], "#ff0000", "#0000ff", false)[1] // {pos: 1, r: 0, g: 0, b: 255, a: 1}
 * @example resolveStops([[0, "fg"], [1, "fg0"]], "#ff0000", "#0000ff", false)[1].a // 0
 * @example resolveStops([[0, "#000000"], [1, "#ffffff"]], "#000000", "#000000", true)[0].r // 255
 */
export function resolveStops(stops, fg, bg, reverse) {
  const colour = token => {
    if (token === "fg0") return {...hexToRgb(fg), a: 0};
    const hex = token === "fg" ? fg : token === "bg" ? bg : token;
    return {...hexToRgb(hex), a: hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1};
  };
  const resolved = stops.map(([pos, token]) => ({pos, ...colour(token)}));
  return reverse ? resolved.map(stop => ({...stop, pos: 1 - stop.pos})).reverse() : resolved;
}

/**
 * Pure function. A 256-entry RGBA colour table along resolved stops (straight alpha).
 *
 * @example gradientTable([{pos: 0, r: 0, g: 0, b: 0, a: 1}, {pos: 1, r: 255, g: 255, b: 255, a: 1}])[4 * 128] // 128
 */
export function gradientTable(stops) {
  const table = new Uint8ClampedArray(TABLE_SIZE * 4);
  let k = 0;
  for (let i = 0; i < TABLE_SIZE; i++) {
    const t = i / (TABLE_SIZE - 1);
    while (k < stops.length - 2 && t > stops[k + 1].pos) k++;
    const a = stops[k], b = stops[k + 1] ?? a;
    const f = b.pos === a.pos ? 0 : Math.max(0, Math.min(1, (t - a.pos) / (b.pos - a.pos)));
    table.set([a.r + (b.r - a.r) * f, a.g + (b.g - a.g) * f, a.b + (b.b - a.b) * f, 255 * (a.a + (b.a - a.a) * f)], i * 4);
  }
  return table;
}

/**
 * Pure function. The position 0..1 along a gradient of a type for a point, with the gradient running from `a` to `b`.
 *
 * @param {"linear"|"radial"|"angle"|"reflected"|"diamond"} type
 * @returns {number} 0..1
 *
 * @example gradientT("linear", 5, 0, {x: 0, y: 0}, {x: 10, y: 0}) // 0.5
 * @example gradientT("radial", 0, 5, {x: 0, y: 0}, {x: 10, y: 0}) // 0.5
 * @example gradientT("reflected", -5, 0, {x: 0, y: 0}, {x: 10, y: 0}) // 0.5
 * @example gradientT("diamond", 3, 4, {x: 0, y: 0}, {x: 10, y: 0}) // 0.7
 */
export function gradientT(type, x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
  const px = x - a.x, py = y - a.y;
  const along = (px * dx + py * dy) / (length * length), across = (-px * dy + py * dx) / (length * length);
  const clamp = v => Math.max(0, Math.min(1, v));
  if (type === "radial") return clamp(Math.hypot(px, py) / length);
  if (type === "reflected") return clamp(Math.abs(along));
  if (type === "diamond") return clamp(Math.abs(along) + Math.abs(across));
  if (type === "angle") return (((Math.atan2(across, along) / (2 * Math.PI)) % 1) + 1) % 1;
  return clamp(along);
}

const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Pure function. Ordered-dither offset in -0.5..0.5 for a pixel, so smooth gradients do not band in 8 bits.
 *
 * @example ditherOffset(0, 0) // -0.46875
 * @example ditherOffset(1, 0) // 0.03125
 */
export function ditherOffset(x, y) {
  return (BAYER_4[(y & 3) * 4 + (x & 3)] + 0.5) / BAYER_4.length - 0.5;
}

/**
 * Command. Render a gradient into straight RGBA pixels covering a rectangle of the document.
 *
 * @param {{x:number,y:number,w:number,h:number}} rect - Document pixels to fill
 * @param {string} type
 * @param {{x:number,y:number}} a - Gradient start, document pixels
 * @param {{x:number,y:number}} b - Gradient end
 * @param {Uint8ClampedArray} table - From gradientTable
 * @param {boolean} dither
 * @returns {ImageData} (rect.w × rect.h) RGBA
 */
export function renderGradient(rect, type, a, b, table, dither) {
  const image = new ImageData(rect.w, rect.h);
  const out = image.data;
  for (let y = 0; y < rect.h; y++) for (let x = 0; x < rect.w; x++) {
    let t = gradientT(type, rect.x + x + 0.5, rect.y + y + 0.5, a, b);
    if (dither) t = Math.max(0, Math.min(1, t + ditherOffset(x, y) / (TABLE_SIZE - 1)));
    const i = Math.round(t * (TABLE_SIZE - 1)) * 4, o = (y * rect.w + x) * 4;
    out[o] = table[i]; out[o + 1] = table[i + 1]; out[o + 2] = table[i + 2]; out[o + 3] = table[i + 3];
  }
  return image;
}
