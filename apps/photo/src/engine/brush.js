// Brush engine: round tips with hardness, dab spacing along a stroke, pressure and smoothing.
import {makeCanvas, context2d} from "./surface.js";

const TIP_STOPS = 12;  // gradient stops that approximate the soft falloff curve
const tipCache = new Map();

/**
 * Pure function. Brush tip coverage at a distance from the centre: 1 inside the hard core, then a smooth fall to 0.
 *
 * @param {number} r - Distance from the centre as a fraction of the radius (0..1)
 * @param {number} hardness - 0 (all soft) .. 1 (hard edge)
 * @returns {number} 0..1
 *
 * @example tipFalloff(0.2, 0.5) // 1
 * @example tipFalloff(1, 0.5) // 0
 * @example tipFalloff(0.75, 0.5) // 0.5
 */
export function tipFalloff(r, hardness) {
  const core = Math.min(hardness, 0.999);
  if (r <= core) return 1;
  if (r >= 1) return 0;
  const t = (r - core) / (1 - core);
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Command (cached). A round tip canvas: the colour with alpha = falloff. Size in pixels (at least 1).
 *
 * @param {number} diameter
 * @param {number} hardness
 * @param {string} color - CSS colour
 * @returns {HTMLCanvasElement}
 */
export function brushTip(diameter, hardness, color) {
  const size = Math.max(1, Math.ceil(diameter));
  const key = `${size}:${hardness.toFixed(3)}:${color}`;
  const cached = tipCache.get(key);
  if (cached) return cached;
  if (tipCache.size > 64) tipCache.delete(tipCache.keys().next().value);  // tips are cheap to remake; keep memory flat while sizes change
  const canvas = makeCanvas(size, size);
  const ctx = context2d(canvas);
  const radius = size / 2;
  const gradient = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  for (let i = 0; i <= TIP_STOPS; i++) {
    const r = i / TIP_STOPS;
    gradient.addColorStop(r, `rgba(0,0,0,${tipFalloff(r, hardness)})`);
  }
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(radius, radius, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  tipCache.set(key, canvas);
  return canvas;
}

/**
 * Pure function. Dab positions from `from` to `to` (exclusive of from), spaced `step` apart, carrying the leftover
 * distance to the next segment. Pressure is interpolated linearly.
 *
 * @param {{x:number,y:number,p:number}} from
 * @param {{x:number,y:number,p:number}} to
 * @param {number} step - Pixels between dabs (> 0)
 * @param {number} carry - Distance already travelled since the last dab
 * @returns {{dabs: {x:number,y:number,p:number}[], carry: number}}
 *
 * @example spaceDabs({x: 0, y: 0, p: 1}, {x: 10, y: 0, p: 1}, 4, 0).dabs.map(d => d.x) // [4, 8]
 * @example spaceDabs({x: 0, y: 0, p: 1}, {x: 10, y: 0, p: 1}, 4, 0).carry // 2
 */
export function spaceDabs(from, to, step, carry) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const dabs = [];
  let t = step - carry;
  while (t <= length) {
    const f = length ? t / length : 0;
    dabs.push({x: from.x + dx * f, y: from.y + dy * f, p: from.p + (to.p - from.p) * f});
    t += step;
  }
  return {dabs, carry: length - (t - step)};
}

/**
 * Pure function. Lazy smoothing: move the smoothed point a fraction of the way to the raw point.
 *
 * @param {{x:number,y:number,p:number}} smoothed
 * @param {{x:number,y:number,p:number}} raw
 * @param {number} amount - 0 (no smoothing) .. 1 (never moves)
 *
 * @example smoothPoint({x: 0, y: 0, p: 1}, {x: 10, y: 0, p: 1}, 0.5) // {x: 5, y: 0, p: 1}
 */
export function smoothPoint(smoothed, raw, amount) {
  const k = 1 - Math.min(amount, 0.95);
  return {x: smoothed.x + (raw.x - smoothed.x) * k, y: smoothed.y + (raw.y - smoothed.y) * k, p: smoothed.p + (raw.p - smoothed.p) * k};
}

/**
 * Pure function. The pen pressure to use: the pen's own, or full for a mouse or touch (they report 0.5 while pressed).
 *
 * @example effectivePressure({pointerType: "pen", pressure: 0.3}) // 0.3
 * @example effectivePressure({pointerType: "mouse", pressure: 0.5}) // 1
 */
export function effectivePressure(event) {
  return event.pointerType === "pen" ? event.pressure : 1;
}

/**
 * Pure function. Dab diameter and alpha from brush options and pressure.
 *
 * @param {{size:number, flow:number, pressureSize:boolean, pressureOpacity:boolean}} options
 * @param {number} pressure - 0..1
 *
 * @example dabShape({size: 20, flow: 1, pressureSize: true, pressureOpacity: false}, 0.5) // {diameter: 10, alpha: 1}
 */
export function dabShape(options, pressure) {
  const minFraction = 0.05;  // a feather-light pen touch still leaves a mark
  const p = Math.max(minFraction, pressure);
  return {diameter: Math.max(1, options.size * (options.pressureSize ? p : 1)), alpha: options.flow * (options.pressureOpacity ? p : 1)};
}
