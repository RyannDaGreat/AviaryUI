/**
 * Colour helpers for the inspector: hex ↔ HSV, parsing what a user types, mixing, and sampling gradient stops.
 * All colours in the document are "#rrggbb" strings with a separate alpha 0..1; culori does the conversions.
 */
import {converter, formatHex, parse} from "culori";

const toHsv = converter("hsv");
const toRgb = converter("rgb");
const HUE_DEGREES = 360;
const BYTE = 255;
const PERCENT = 100;  // parsed alpha is kept to whole percents
const DARKEN_THRESHOLD = 0.55;  // a colour lighter than this gets a darker partner in a new gradient
const DARKER_BY = 0.28;  // a light colour's partner: this fraction of the way to black
const LIGHTER_BY = 0.45;  // a dark colour's partner: this fraction of the way to white (dark colours need more to read as a step)
const DIVISION_GUARD = 1e-9;  // stops at one offset would divide by zero
const ALPHA_DECIMALS = 1e4;  // alpha is stored to four decimals

/**
 * Pure function. A colour as {h, s, v}: hue 0..360 (0 for greys), saturation and value 0..1.
 *
 * Args:
 *     hex (string): "#rrggbb"
 *
 * Returns:
 *     {h: number, s: number, v: number}
 *
 * Examples:
 *     >>> hexToHsv("#ff0000")
 *     {h: 0, s: 1, v: 1}
 *     >>> hexToHsv("#808080").s
 *     0
 */
export function hexToHsv(hex) {
  const c = toHsv(hex);
  if (!c) throw new Error(`Not a colour: ${hex}`);
  return {h: c.h ?? 0, s: c.s, v: c.v};
}

/**
 * Pure function. "#rrggbb" from {h, s, v} (hue 0..360, s and v 0..1).
 *
 * Examples:
 *     >>> hsvToHex({h: 120, s: 1, v: 1})
 *     "#00ff00"
 *     >>> hsvToHex({h: 0, s: 0, v: 0})
 *     "#000000"
 */
export function hsvToHex({h, s, v}) {
  return formatHex({mode: "hsv", h: ((h % HUE_DEGREES) + HUE_DEGREES) % HUE_DEGREES, s, v});
}

/**
 * Pure function. Parses what a user typed into a colour: "#abc", "abc", "#aabbcc", "aabbccdd" (with alpha), names such as
 * "tomato", rgb(...). Returns null when it is not a colour.
 *
 * Returns:
 *     {color: string, alpha?: number} | null
 *
 * Examples:
 *     >>> parseColor("abc")
 *     {color: "#aabbcc"}
 *     >>> parseColor("#ff000080")
 *     {color: "#ff0000", alpha: 0.5}
 *     >>> parseColor("nope")
 *     null
 */
export function parseColor(text) {
  const t = String(text).trim();
  const c = parse(/^[0-9a-f]{3,8}$/i.test(t) ? "#" + t : t);
  if (!c) return null;
  const out = {color: formatHex(c)};
  if (c.alpha !== undefined && c.alpha < 1) out.alpha = Math.round(c.alpha * PERCENT) / PERCENT;
  return out;
}

/**
 * Pure function. "#rrggbbaa" for CSS gradients (the colour with its alpha).
 *
 * Examples:
 *     >>> withAlpha("#ff0000", 0.5)
 *     "#ff000080"
 *     >>> withAlpha("#ff0000", 1)
 *     "#ff0000ff"
 */
export function withAlpha(hex, alpha = 1) {
  return hex + Math.round(alpha * BYTE).toString(16).padStart(2, "0");
}

/**
 * Pure function. Linear mix of two colours in sRGB: t = 0 gives a, t = 1 gives b.
 *
 * Examples:
 *     >>> mixHex("#000000", "#ffffff", 0.5)
 *     "#808080"
 */
export function mixHex(a, b, t) {
  const x = toRgb(a), y = toRgb(b);
  return formatHex({mode: "rgb", r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t});
}

/**
 * Pure function. A partner for a colour in a new gradient: lighter colours get a darker partner and the reverse.
 *
 * Examples:
 *     >>> shadeOf("#ffffff")
 *     "#b8b8b8"
 *     >>> shadeOf("#000000")
 *     "#737373"
 */
export function shadeOf(hex) {
  return hexToHsv(hex).v > DARKEN_THRESHOLD ? mixHex(hex, "#000000", DARKER_BY) : mixHex(hex, "#ffffff", LIGHTER_BY);
}

/**
 * Pure function. The colour and alpha of a sorted stop list at `offset`, interpolated linearly (outside the ends, the end stop).
 *
 * Args:
 *     stops (Array): [{offset, color, alpha?}] sorted by offset
 *     offset (number): 0..1
 *
 * Returns:
 *     {color: string, alpha: number}
 *
 * Examples:
 *     >>> sampleStops([{offset: 0, color: "#000000", alpha: 1}, {offset: 1, color: "#ffffff", alpha: 0}], 0.5)
 *     {color: "#808080", alpha: 0.5}
 */
export function sampleStops(stops, offset) {
  const first = stops[0], last = stops[stops.length - 1];
  if (offset <= first.offset) return {color: first.color, alpha: first.alpha ?? 1};
  if (offset >= last.offset) return {color: last.color, alpha: last.alpha ?? 1};
  const hi = stops.findIndex(s => s.offset >= offset), a = stops[hi - 1], b = stops[hi];
  const t = (offset - a.offset) / Math.max(b.offset - a.offset, DIVISION_GUARD);
  const alpha = (a.alpha ?? 1) + ((b.alpha ?? 1) - (a.alpha ?? 1)) * t;
  return {color: mixHex(a.color, b.color, t), alpha: Math.round(alpha * ALPHA_DECIMALS) / ALPHA_DECIMALS};
}
