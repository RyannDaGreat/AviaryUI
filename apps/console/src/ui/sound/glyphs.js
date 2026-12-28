// Little line pictures of the 8 waves and the 8 SFX effects, and the wave colours. A glyph is a list of strokes; a stroke
// is a list of [x, y] points in a unit box (0..1, y down). The same glyph draws as an SVG path in the pickers and on the
// SFX editor's canvas lanes, so a wave or effect looks the same everywhere.
import {paletteHex} from "../../machine/spec.js";

const SINE_POINTS = 16;  // enough segments for a smooth curve at icon size

/**
 * Pure function. Points of a sine curve across the unit box.
 *
 * @param {number} cycles
 * @param {number} amplitude - 0..0.5 of the box height
 * @param {(t: number) => number} [envelope] - amplitude factor at t in 0..1
 * @returns {number[][]}
 *
 * @example sinePoints(1, 0.3)[0] // [0, 0.5]
 * @example sinePoints(1, 0.3).length // 17
 */
export function sinePoints(cycles, amplitude, envelope = () => 1) {
  return Array.from({length: SINE_POINTS + 1}, (_, i) => {
    const t = i / SINE_POINTS;
    return [t, 0.5 - amplitude * envelope(t) * Math.sin(2 * Math.PI * cycles * t) + 0];
  });
}

const LOW = 0.8, HIGH = 0.2;  // a wave's low and high levels in the unit box (y down)

/** Glyph per wave (spec WAVES order: square, pulse 25%, pulse 12%, triangle, saw, sine, noise, FM bell). */
export const WAVE_GLYPHS = [
  [[[0, LOW], [0, HIGH], [0.5, HIGH], [0.5, LOW], [1, LOW], [1, HIGH]]],
  [[[0, LOW], [0, HIGH], [0.25, HIGH], [0.25, LOW], [1, LOW], [1, HIGH]]],
  [[[0, LOW], [0, HIGH], [0.125, HIGH], [0.125, LOW], [1, LOW], [1, HIGH]]],
  [[[0, 0.5], [0.25, HIGH], [0.75, LOW], [1, 0.5]]],
  [[[0, LOW], [0.5, HIGH], [0.5, LOW], [1, HIGH], [1, LOW]]],
  [sinePoints(1, 0.3)],
  [[0.5, 0.25, 0.7, 0.35, 0.8, 0.2, 0.6, 0.45, 0.75, 0.3, 0.55, 0.8, 0.4].map((y, i, all) => [i / (all.length - 1), y])],
  [sinePoints(3, 0.32, t => 1 - t)],
];

/** Glyph per SFX effect (spec SFX_EFFECTS order: none, slide, vibrato, drop, swell, fade, trill, echo). */
export const EFFECT_GLYPHS = [
  [[[0.3, 0.5], [0.7, 0.5]]],
  [[[0, LOW], [1, HIGH]]],
  [sinePoints(2, 0.15)],
  [[[0, HIGH], [0.5, 0.3], [0.8, 0.5], [1, LOW]]],
  [[[1, HIGH], [0, 0.5], [1, LOW]]],
  [[[0, HIGH], [1, 0.5], [0, LOW]]],
  [[[0, 0.65], [0.2, 0.65], [0.2, 0.35], [0.4, 0.35], [0.4, 0.65], [0.6, 0.65], [0.6, 0.35], [0.8, 0.35], [0.8, 0.65], [1, 0.65]]],
  [[[0, LOW], [0.1, HIGH], [0.45, LOW]], [[0.5, LOW], [0.6, 0.5], [0.95, LOW]]],
];

/** Short names, three letters, for the effect pickers (the waves use spec WAVE_SHORT). */
export const EFFECT_SHORT = ["---", "SLD", "VIB", "DRP", "SWL", "FAD", "TRL", "ECH"];

/** Palette colour per wave: red, orange, yellow, green, sky, lavender, slate, pink (game colours, the same in every theme;
 * noise is slate, not frost: frost vanishes on the light themes' canvas). */
const WAVE_PALETTE = [8, 9, 10, 11, 12, 13, 5, 14];
export const WAVE_COLOURS = WAVE_PALETTE.map(index => paletteHex()[index]);

/**
 * Pure function. An SVG path string for a glyph drawn into a box.
 *
 * @param {number[][][]} glyph - strokes of unit-box points
 * @param {number} x - box left
 * @param {number} y - box top
 * @param {number} w - box width
 * @param {number} h - box height
 * @returns {string}
 *
 * @example glyphPath([[[0, 0], [1, 1]]], 0, 0, 10, 10) // "M0 0L10 10"
 */
export function glyphPath(glyph, x, y, w, h) {
  const round = value => Math.round(value * 100) / 100;
  return glyph.map(stroke => stroke.map(([px, py], i) => `${i ? "L" : "M"}${round(x + px * w)} ${round(y + py * h)}`).join("")).join("");
}
