/**
 * Sketch view maths: the mapping between sketch coordinates (mm, y up) and screen pixels (y down), zoom, the adaptive
 * grid and fitting. A view is {zoom, panX, panY}: sketch (x, y) appears at screen (x·zoom + panX, −y·zoom + panY),
 * which is PanZoom's world→screen map with world = (x, −y) and the viewport's lockedView contract.
 */

const GRID_SEQUENCE = [1, 2, 5];  // grid steps go 1-2-5 per decade, like a drafting scale
const WHEEL_ZOOM_PER_PIXEL = 0.0025;  // 2^(0.0025·100) ≈ 1.19× per 100-pixel mouse-wheel notch
const WHEEL_NOTCH_MIN = 50;  // mouse-wheel notches report 100 (or 100/devicePixelRatio, ≥ 50); trackpad scrolls report small deltas

/**
 * Pure function. Screen pixel of a sketch point.
 *
 * @param {{zoom: number, panX: number, panY: number}} view
 * @param {number} x
 * @param {number} y
 * @returns {{x: number, y: number}}
 *
 * @example toScreen({zoom: 2, panX: 100, panY: 50}, 10, 5) // {x: 120, y: 40}
 */
export function toScreen(view, x, y) {
  return {x: x * view.zoom + view.panX, y: -y * view.zoom + view.panY};
}

/**
 * Pure function. Sketch point under a screen pixel.
 *
 * @param {{zoom: number, panX: number, panY: number}} view
 * @param {number} sx
 * @param {number} sy
 * @returns {{x: number, y: number}}
 *
 * @example toSketch({zoom: 2, panX: 100, panY: 50}, 120, 40) // {x: 10, y: 5}
 */
export function toSketch(view, sx, sy) {
  return {x: (sx - view.panX) / view.zoom, y: -(sy - view.panY) / view.zoom};
}

/**
 * Pure function. The view zoomed by a factor about a screen pixel (that pixel keeps showing the same sketch point).
 *
 * @param {{zoom: number, panX: number, panY: number}} view
 * @param {number} sx
 * @param {number} sy
 * @param {number} factor - > 1 zooms in
 * @returns {{zoom: number, panX: number, panY: number}}
 *
 * @example zoomAbout({zoom: 1, panX: 0, panY: 0}, 100, 100, 2) // {zoom: 2, panX: -100, panY: -100}
 */
export function zoomAbout(view, sx, sy, factor) {
  const zoom = view.zoom * factor;
  return {zoom, panX: sx - (sx - view.panX) * factor, panY: sy - (sy - view.panY) * factor};
}

/**
 * Pure function. Whether a wheel event comes from a mouse wheel (which should zoom) rather than a trackpad two-finger
 * scroll (which pans). Mouse wheels report line-mode deltas (Firefox) or big whole-pixel vertical steps with no
 * horizontal part; trackpads report small, often fractional deltas on both axes.
 *
 * @param {{deltaMode: number, deltaX: number, deltaY: number}} event
 * @param {number} [pixelRatio] - window.devicePixelRatio (Chrome divides notch deltas by it)
 * @returns {boolean}
 *
 * @example isMouseWheel({deltaMode: 0, deltaX: 0, deltaY: 100}) // true
 * @example isMouseWheel({deltaMode: 0, deltaX: 0.5, deltaY: 3.2}) // false
 * @example isMouseWheel({deltaMode: 1, deltaX: 0, deltaY: 3}) // true
 */
export function isMouseWheel(event, pixelRatio = 1) {
  if (event.deltaMode === 1) return true;
  const steps = Math.abs(event.deltaY);
  const whole = Number.isInteger(steps) || Number.isInteger(Math.round(steps * pixelRatio * 1000) / 1000);
  return event.deltaX === 0 && steps >= WHEEL_NOTCH_MIN && whole;
}

/**
 * Pure function. Zoom factor for one mouse-wheel event (scrolling down zooms out).
 *
 * @param {{deltaMode: number, deltaY: number}} event
 * @returns {number}
 *
 * @example wheelZoomFactor({deltaMode: 0, deltaY: -100}) // 1.189207115002721
 * @example wheelZoomFactor({deltaMode: 1, deltaY: 3}) // ~0.84 (three lines count as 100 px)
 */
export function wheelZoomFactor(event) {
  const LINE_PIXELS = 100 / 3;  // Firefox reports 3 lines per notch; count a notch as 100 px like Chrome
  const pixels = event.deltaMode === 1 ? event.deltaY * LINE_PIXELS : event.deltaY;
  return Math.pow(2, -pixels * WHEEL_ZOOM_PER_PIXEL);
}

/**
 * Pure function. The smallest 1-2-5 step (…, 0.5, 1, 2, 5, 10, …) that is at least `minimum`.
 *
 * @param {number} minimum - > 0
 * @returns {number}
 *
 * @example niceStep(3) // 5
 * @example niceStep(0.13) // 0.2
 * @example niceStep(10) // 10
 */
export function niceStep(minimum) {
  const decade = Math.pow(10, Math.floor(Math.log10(minimum)));
  for (const lead of [...GRID_SEQUENCE, 10]) {
    const step = lead * decade;
    if (step >= minimum * (1 - 1e-9)) return Number(step.toPrecision(12));
  }
  throw new Error(`niceStep: no step for ${minimum}`);
}

/**
 * Pure function. The ratio from a 1-2-5 minor step to its major step: 1→5, 2→10, 5→10.
 *
 * @param {number} step - a niceStep value
 * @returns {number}
 *
 * @example majorRatio(2) // 5
 * @example majorRatio(0.5) // 2
 * @example majorRatio(10) // 5
 */
export function majorRatio(step) {
  const lead = Math.round(step / Math.pow(10, Math.floor(Math.log10(step) + 1e-9)));
  return lead === 5 ? 2 : 5;
}

/**
 * Pure function. SVG path data for the grid lines that cross a screen rectangle, minor and major apart.
 *
 * @param {{zoom: number, panX: number, panY: number}} view
 * @param {number} width - screen width (px)
 * @param {number} height - screen height (px)
 * @param {number} minPixels - the smallest allowed minor spacing on screen
 * @returns {{minor: string, major: string, step: number, majorStep: number}}
 *
 * @example gridPaths({zoom: 1, panX: 0, panY: 0}, 20, 20, 10).step // 10
 * @example gridPaths({zoom: 1, panX: 0, panY: 0}, 20, 20, 10).major // "M0.5 0V20M0 0.5H20" (sketch 0 is a major line)
 */
export function gridPaths(view, width, height, minPixels) {
  const step = niceStep(minPixels / view.zoom);
  const majorStep = step * majorRatio(step);
  const lo = toSketch(view, 0, height), hi = toSketch(view, width, 0);
  let minor = "", major = "";
  const crisp = value => Math.round(value - 0.5) + 0.5;  // a one-pixel line centred on a pixel row is sharp, not a two-pixel blur
  const isMajor = value => Math.abs(value / majorStep - Math.round(value / majorStep)) < 1e-6;
  for (let i = Math.ceil(lo.x / step); i * step <= hi.x; i++) {
    const sx = crisp(toScreen(view, i * step, 0).x);
    const d = `M${sx} 0V${height}`;
    if (isMajor(i * step)) major += d; else minor += d;
  }
  for (let i = Math.ceil(lo.y / step); i * step <= hi.y; i++) {
    const sy = crisp(toScreen(view, 0, i * step).y);
    const d = `M0 ${sy}H${width}`;
    if (isMajor(i * step)) major += d; else minor += d;
  }
  return {minor, major, step, majorStep};
}

/**
 * Pure function. The view that shows a sketch-space box centred with a margin.
 *
 * @param {{minX: number, minY: number, maxX: number, maxY: number}} box - sketch coordinates
 * @param {number} width - screen width (px)
 * @param {number} height - screen height (px)
 * @param {number} fill - share of the smaller screen side the box may use (0..1)
 * @returns {{zoom: number, panX: number, panY: number}}
 *
 * @example fitView({minX: -10, minY: -10, maxX: 10, maxY: 10}, 200, 100, 0.5) // {zoom: 2.5, panX: 100, panY: 50}
 */
export function fitView(box, width, height, fill) {
  const w = Math.max(box.maxX - box.minX, Number.EPSILON), h = Math.max(box.maxY - box.minY, Number.EPSILON);
  const zoom = Math.min((width * fill) / w, (height * fill) / h);
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  return {zoom, panX: width / 2 - cx * zoom, panY: height / 2 + cy * zoom};
}
