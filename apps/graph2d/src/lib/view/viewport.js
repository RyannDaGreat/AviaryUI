/**
 * Graph viewport math. A view is the screen transform `{zoom, panX, panY, aspect}`:
 *   screen x = panX + x · zoom,   screen y = panY − y · zoom · aspect   (CSS pixels, y grows downward on screen)
 * `zoom` is pixels per x unit; `aspect` is (pixels per y unit) / (pixels per x unit), 1 for square graph paper.
 * This matches SvelteLib PanZoom's {zoom, panX, panY}, so PanZoom drives the graph directly.
 */

const MAJOR_SPACING_PX = 90;  // aim for a labelled grid line about every 90 px: room for a label like "-0.0005"
const NICE_STEPS = [1, 2, 5];  // grid steps are 1, 2 or 5 times a power of ten
const MINOR_DIVISIONS = {1: 5, 2: 4, 5: 5};  // minor lines per major step: fifths of 1 and 5, quarters of 2
const PI_FRACTIONS = [[1, 12], [1, 6], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [5, 1], [10, 1], [20, 1], [50, 1], [100, 1]];  // π-tick steps (n/d)·π

/**
 * Pure function. World bounds visible in a view of the given size.
 *
 * @param {{zoom: number, panX: number, panY: number, aspect: number}} view
 * @param {number} width - CSS px
 * @param {number} height - CSS px
 * @returns {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}}
 * @example viewBounds({zoom: 10, panX: 100, panY: 50, aspect: 1}, 200, 100) // {xmin: -10, xmax: 10, ymin: -5, ymax: 5, width: 200, height: 100}
 */
export function viewBounds(view, width, height) {
  const yScale = view.zoom * view.aspect;
  return {xmin: -view.panX / view.zoom, xmax: (width - view.panX) / view.zoom, ymin: (view.panY - height) / yScale, ymax: view.panY / yScale, width, height};
}

/**
 * Pure function. The view that shows the given world bounds in a box of the given size. With `lockAspect`, the
 * aspect stays 1 and the bounds are centred and padded on one axis to fit.
 *
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number}} bounds
 * @param {number} width
 * @param {number} height
 * @param {boolean} lockAspect
 * @returns {{zoom: number, panX: number, panY: number, aspect: number}}
 * @example viewForBounds({xmin: -10, xmax: 10, ymin: -5, ymax: 5}, 200, 100, true) // {zoom: 10, panX: 100, panY: 50, aspect: 1}
 * @example viewForBounds({xmin: 0, xmax: 10, ymin: 0, ymax: 1000}, 100, 100, false).aspect // 0.01
 */
export function viewForBounds(bounds, width, height, lockAspect) {
  const zoomX = width / (bounds.xmax - bounds.xmin);
  const zoomY = height / (bounds.ymax - bounds.ymin);
  const zoom = lockAspect ? Math.min(zoomX, zoomY) : zoomX;
  const aspect = lockAspect ? 1 : zoomY / zoomX;
  const cx = (bounds.xmin + bounds.xmax) / 2, cy = (bounds.ymin + bounds.ymax) / 2;
  return {zoom, panX: width / 2 - cx * zoom, panY: height / 2 + cy * zoom * aspect, aspect};
}

/**
 * Pure function. World point to screen point.
 *
 * @param {{zoom: number, panX: number, panY: number, aspect: number}} view
 * @param {number} x
 * @param {number} y
 * @returns {{x: number, y: number}}
 * @example worldToScreen({zoom: 10, panX: 100, panY: 50, aspect: 1}, 1, 2) // {x: 110, y: 30}
 */
export function worldToScreen(view, x, y) {
  return {x: view.panX + x * view.zoom, y: view.panY - y * view.zoom * view.aspect};
}

/**
 * Pure function. Screen point to world point.
 *
 * @param {{zoom: number, panX: number, panY: number, aspect: number}} view
 * @param {number} sx
 * @param {number} sy
 * @returns {{x: number, y: number}}
 * @example screenToWorld({zoom: 10, panX: 100, panY: 50, aspect: 1}, 110, 30) // {x: 1, y: 2}
 */
export function screenToWorld(view, sx, sy) {
  return {x: (sx - view.panX) / view.zoom, y: (view.panY - sy) / (view.zoom * view.aspect)};
}

/**
 * Pure function. A "nice" grid step (1, 2 or 5 × 10^k) so that labelled lines are about MAJOR_SPACING_PX apart.
 *
 * @param {number} pixelsPerUnit
 * @returns {{step: number, minor: number, mantissa: number, exponent: number}}
 * @example niceStep(45) // {step: 2, minor: 0.5, mantissa: 2, exponent: 0}
 * @example niceStep(1000).step // 0.1
 */
export function niceStep(pixelsPerUnit) {
  const raw = MAJOR_SPACING_PX / pixelsPerUnit;
  let exponent = Math.floor(Math.log10(raw));
  let mantissa = NICE_STEPS.find(m => m * 10 ** exponent >= raw);
  if (!mantissa) { mantissa = 1; exponent += 1; }
  const step = exponent < 0 ? mantissa / 10 ** -exponent : mantissa * 10 ** exponent;  // divide for negative powers: 1/10 is exact where 10**-1 is not
  return {step, minor: step / MINOR_DIVISIONS[mantissa], mantissa, exponent};
}

/**
 * Pure function. A π-multiple grid step for a trigonometric x axis.
 *
 * @param {number} pixelsPerUnit
 * @returns {{step: number, minor: number, numerator: number, denominator: number}}
 * @example piStep(60).denominator // 2
 */
export function piStep(pixelsPerUnit) {
  const raw = MAJOR_SPACING_PX / pixelsPerUnit;
  const [numerator, denominator] = PI_FRACTIONS.find(([n, d]) => (n / d) * Math.PI >= raw) ?? PI_FRACTIONS.at(-1);
  const step = (numerator / denominator) * Math.PI;
  return {step, minor: step / (denominator === 1 && numerator === 1 ? 4 : 2), numerator, denominator};
}

/**
 * Pure function. Multiples of `step` inside [lo, hi], as integers k (value = k · step) so labels never show float noise.
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} step
 * @returns {number[]}
 * @example tickIndices(-1.1, 2.3, 1) // [-1, 0, 1, 2]
 */
export function tickIndices(lo, hi, step) {
  const first = Math.ceil(lo / step), last = Math.floor(hi / step);
  const out = [];
  for (let k = first; k <= last; k++) out.push(k);
  return out;
}

/**
 * Pure function. Axis label text for tick k of a decimal step. Uses fixed decimals from the step's exponent, and
 * scientific form ("2×10⁵" written as mantissa and exponent parts) for very large or small values.
 *
 * @param {number} k
 * @param {{step: number, mantissa: number, exponent: number}} nice
 * @returns {{text: string, exponent: string|null}} - exponent is set for scientific form (render as superscript)
 * @example tickLabel(3, niceStep(45)) // {text: '6', exponent: null}
 * @example tickLabel(-2, niceStep(1000)) // {text: '−0.2', exponent: null}
 * @example tickLabel(4, {step: 2e7, mantissa: 2, exponent: 7}) // {text: '8×10', exponent: '7'}
 */
export function tickLabel(k, nice) {
  const SCIENTIFIC_ABOVE = 6, SCIENTIFIC_BELOW = -4;  // beyond 10^6 or below 10^-4, digits are unreadable: switch to a×10^n
  const MINUS = '−';  // a true minus sign: as wide as the plus, unlike the hyphen
  if (k === 0) return {text: '0', exponent: null};
  if (nice.exponent > SCIENTIFIC_ABOVE || nice.exponent < SCIENTIFIC_BELOW) {
    const mantissa = k * nice.mantissa;
    const shift = Math.floor(Math.log10(Math.abs(mantissa)));
    const scaled = mantissa / 10 ** shift;
    return {text: `${scaled < 0 ? MINUS : ''}${trimNumber(Math.abs(scaled), 1)}×10`, exponent: String(nice.exponent + shift)};
  }
  const decimals = Math.max(0, -nice.exponent);
  return {text: (k * nice.step).toFixed(decimals).replace('-', MINUS), exponent: null};
}

/**
 * Pure function. Label for tick k of a π step: "π", "-2π", "π/2", "3π/4".
 *
 * @param {number} k
 * @param {{numerator: number, denominator: number}} pi
 * @returns {string}
 * @example piLabel(1, {numerator: 1, denominator: 2}) // 'π/2'
 * @example piLabel(-4, {numerator: 1, denominator: 2}) // '−2π'
 * @example piLabel(3, {numerator: 1, denominator: 4}) // '3π/4'
 */
export function piLabel(k, pi) {
  if (k === 0) return '0';
  let n = k * pi.numerator, d = pi.denominator;
  const g = gcd(Math.abs(n), d);
  n /= g; d /= g;
  const sign = n < 0 ? '−' : '';
  const coefficient = Math.abs(n) === 1 ? '' : String(Math.abs(n));
  return `${sign}${coefficient}π${d === 1 ? '' : '/' + d}`;
}

/**
 * Pure function. Greatest common divisor of two non-negative integers.
 *
 * @param {number} a
 * @param {number} b
 * @returns {number}
 * @example gcd(12, 18) // 6
 */
export function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

/**
 * Pure function. A number shown with at most `digits` decimals and no trailing zeros.
 *
 * @param {number} value
 * @param {number} digits
 * @returns {string}
 * @example trimNumber(2.5000, 3) // '2.5'
 * @example trimNumber(1.23456, 3) // '1.235'
 */
export function trimNumber(value, digits) {
  return String(Number(value.toFixed(digits)));
}

/**
 * Pure function. Short display of a coordinate for point labels: enough significant digits for the current zoom.
 *
 * @param {number} value
 * @param {number} pixelsPerUnit - finer zoom shows more digits
 * @returns {string}
 * @example formatCoordinate(1.23456789, 100) // '1.235'
 * @example formatCoordinate(-0.0000001, 100) // '0'
 */
export function formatCoordinate(value, pixelsPerUnit) {
  const EXTRA_DIGITS = 1;  // one digit beyond the pixel's resolution, so neighbouring pixels read differently
  const digits = Math.max(0, Math.min(12, Math.ceil(Math.log10(pixelsPerUnit)) + EXTRA_DIGITS));  // 12: beyond this, doubles show noise
  const text = trimNumber(value, digits);
  return text === '-0' ? '0' : text;
}
