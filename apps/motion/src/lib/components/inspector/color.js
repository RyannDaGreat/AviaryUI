// Colour maths for the colour picker and the grading wheels (all pure). Colours are [r, g, b] in 0..1.

/**
 * Pure function. HSV to RGB.
 *
 * @param {number} h - Hue in degrees (any value, wraps)
 * @param {number} s - Saturation 0..1
 * @param {number} v - Value 0..1
 * @returns {number[]} [r, g, b]
 *
 * @example hsvToRgb(0, 1, 1) // [1, 0, 0]
 * @example hsvToRgb(120, 1, 0.5) // [0, 0.5, 0]
 * @example hsvToRgb(210, 0.5, 1) // [0.5, 0.75, 1]
 */
export function hsvToRgb(h, s, v) {
  const hue = ((h % 360) + 360) % 360;
  const channel = n => {
    const k = (n + hue / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [channel(5), channel(3), channel(1)];
}

/**
 * Pure function. RGB to HSV (hue 0 for greys).
 *
 * @param {number[]} rgb
 * @returns {number[]} [h degrees, s, v]
 *
 * @example rgbToHsv([1, 0, 0]) // [0, 1, 1]
 * @example rgbToHsv([0.5, 0.75, 1]) // [210, 0.5, 1]
 * @example rgbToHsv([0.2, 0.2, 0.2]) // [0, 0, 0.2]
 */
export function rgbToHsv([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  return [(h + 360) % 360, max > 0 ? delta / max : 0, max];
}

/**
 * Pure function. RGB to a six-digit hex string (channels outside 0..1 are shown at the nearest edge: hex cannot hold them).
 *
 * @param {number[]} rgb
 * @returns {string}
 *
 * @example rgbToHex([1, 0.5, 0]) // "#ff8000"
 */
export const rgbToHex = rgb => "#" + rgb.map(channel => Math.round(Math.min(1, Math.max(0, channel)) * 255).toString(16).padStart(2, "0")).join("");

/**
 * Pure function. A hex colour ("#ff8000", "ff8000", "#f80") to RGB, or null when it is not one.
 *
 * @param {string} text
 * @returns {number[]|null}
 *
 * @example hexToRgb("#ff8000") // [1, 0.50196, 0]
 * @example hexToRgb("f80") // [1, 0.53333, 0]
 * @example hexToRgb("orange") // null
 */
export function hexToRgb(text) {
  let hex = text.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = [...hex].map(digit => digit + digit).join("");
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return [0, 2, 4].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
}

/**
 * Pure function. A colour as a CSS rgb() string (for swatches drawn in markup or on a canvas).
 *
 * @param {number[]} rgb
 * @returns {string}
 *
 * @example cssRgb([1, 0.5, 0]) // "rgb(255 128 0)"
 */
export const cssRgb = rgb => `rgb(${rgb.map(channel => Math.round(Math.min(1, Math.max(0, channel)) * 255)).join(" ")})`;

// The grading wheels. A wheel holds an RGB offset; its puck shows that offset's colour direction (hue angle) and size
// (distance). Only the chroma part of the offset moves the puck: the part shared by all three channels is the master.

/** Screen angle of pure red on a wheel, degrees counter-clockwise from 3 o'clock: where a vectorscope draws red (BT.709 ≈ 103°), so a push on the wheel moves the trace the same way. */
export const WHEEL_RED_ANGLE = 103;

/**
 * Pure function. The chroma part of an RGB offset as a point on the wheel plane: angle (degrees, screen, counter-clockwise
 * from 3 o'clock, red at WHEEL_RED_ANGLE) and distance (in offset units).
 *
 * @param {number[]} offset - [r, g, b] offset
 * @returns {{angle: number, distance: number}}
 *
 * @example rgbToWheel([0, 0, 0]).distance // 0
 * @example rgbToWheel([0.2, -0.1, -0.1]) // {angle: 103, distance: 0.3}
 */
export function rgbToWheel([r, g, b]) {
  const x = r - (g + b) / 2, y = (Math.sqrt(3) / 2) * (g - b);
  const distance = Math.hypot(x, y);
  const angle = distance > 0 ? Math.atan2(y, x) * 180 / Math.PI + WHEEL_RED_ANGLE : 0;
  return {angle: ((angle % 360) + 360) % 360, distance};
}

/**
 * Pure function. A wheel point back to an RGB offset whose channels sum to `master` × 3 (the inverse of rgbToWheel).
 *
 * @param {number} angle - Degrees, screen, counter-clockwise from 3 o'clock
 * @param {number} distance - Offset units
 * @param {number} [master] - The common part added to all three channels
 * @returns {number[]} [r, g, b]
 *
 * @example wheelToRgb(103, 0.3) // [0.2, -0.1, -0.1]
 * @example wheelToRgb(0, 0, 0.1) // [0.1, 0.1, 0.1]
 */
export function wheelToRgb(angle, distance, master = 0) {
  const radians = (angle - WHEEL_RED_ANGLE) * Math.PI / 180;
  const x = distance * Math.cos(radians), y = distance * Math.sin(radians);
  return [master + (2 / 3) * x, master - x / 3 + y / Math.sqrt(3), master - x / 3 - y / Math.sqrt(3)];
}

/**
 * Pure function. The common (grey) part of an RGB offset: its mean.
 *
 * @param {number[]} offset
 * @returns {number}
 *
 * @example offsetMaster([0.3, 0, 0]) // 0.1
 */
export const offsetMaster = ([r, g, b]) => (r + g + b) / 3;

/**
 * Pure function. The hue a wheel shows at a screen angle (for painting its ring).
 *
 * @param {number} angle - Degrees, screen, counter-clockwise from 3 o'clock
 * @returns {number} Hue in degrees, 0 = red
 *
 * @example wheelHue(103) // 0
 * @example wheelHue(223) // 120
 */
export const wheelHue = angle => (((angle - WHEEL_RED_ANGLE) % 360) + 360) % 360;
