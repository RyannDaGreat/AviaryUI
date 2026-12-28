/**
 * Geometry for plot specs (from the engine), computed by the plot algorithms for a padded view and cached, so panning
 * reuses geometry and only zooming far or editing recomputes it.
 */
import {plotExplicit, plotParametric, plotImplicit} from '../plot/index.js';

const PAD = 0.5;  // compute half a view beyond each edge: a pan of up to half the view needs no recompute
const LIVE_LEAF_PX = 4;  // implicit leaves while a slider animates or drags: 4x fewer cells than the resting 2 px, so frames stay quick
const ZOOM_TOLERANCE = 1.5;  // reuse geometry computed at up to 1.5× coarser or finer zoom: segments stay ≤ ~3 px

/**
 * Pure function. The view grown by PAD on every side, with its pixel size grown alike (same resolution).
 *
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} b
 * @returns {object}
 * @example padBounds({xmin: 0, xmax: 10, ymin: 0, ymax: 10, width: 100, height: 100}) // {xmin: -5, xmax: 15, ymin: -5, ymax: 15, width: 200, height: 200}
 */
export function padBounds(b) {
  const dx = (b.xmax - b.xmin) * PAD, dy = (b.ymax - b.ymin) * PAD;
  const grow = 1 + 2 * PAD;
  return {xmin: b.xmin - dx, xmax: b.xmax + dx, ymin: b.ymin - dy, ymax: b.ymax + dy, width: b.width * grow, height: b.height * grow};
}

/**
 * Pure function. Whether geometry computed for `cached` (padded) bounds still serves the view `b`.
 *
 * @param {object} cached - padded bounds geometry was computed for
 * @param {object} b - current view bounds
 * @returns {boolean}
 * @example covers({xmin: -5, xmax: 15, ymin: -5, ymax: 15, width: 200, height: 200}, {xmin: 0, xmax: 10, ymin: 0, ymax: 10, width: 100, height: 100}) // true
 */
export function covers(cached, b) {
  const scaleCached = cached.width / (cached.xmax - cached.xmin), scaleNow = b.width / (b.xmax - b.xmin);
  const scaleCachedY = cached.height / (cached.ymax - cached.ymin), scaleNowY = b.height / (b.ymax - b.ymin);
  const ratio = scaleNow / scaleCached, ratioY = scaleNowY / scaleCachedY;
  const zoomOk = ratio < ZOOM_TOLERANCE && ratio > 1 / ZOOM_TOLERANCE && ratioY < ZOOM_TOLERANCE && ratioY > 1 / ZOOM_TOLERANCE;
  return zoomOk && b.xmin >= cached.xmin && b.xmax <= cached.xmax && b.ymin >= cached.ymin && b.ymax <= cached.ymax;
}

/**
 * Near-pure function (runs user math, which is pure). Geometry of one plot spec for the given (padded) bounds.
 *
 * @param {object} spec - engine PlotSpec
 * @param {object} bounds
 * @returns {{lines: Float64Array[], fills: Float64Array[]}}
 * @example // computeGeometry({type: 'explicit', axis: 'x', f: Math.sin, ineq: null}, bounds).lines.length > 0
 */
export function computeGeometry(spec, bounds) {
  switch (spec.type) {
    case 'explicit': return withFills(plotExplicit(spec, bounds));
    case 'parametric': return withFills(plotParametric(spec, bounds));
    case 'implicit': return withFills(plotImplicit(spec, bounds));
    case 'points': case 'polygon': return {lines: [], fills: []};  // drawn straight from the spec
    default: throw new Error(`Unknown plot type ${spec.type}`);
  }
}

/**
 * Pure function. A plot result with both lists present.
 *
 * @param {{lines?: Float64Array[], fills?: Float64Array[]}} result
 * @returns {{lines: Float64Array[], fills: Float64Array[]}}
 * @example withFills({lines: []}).fills // []
 */
function withFills(result) {
  return {lines: result.lines ?? [], fills: result.fills ?? []};
}

/**
 * A cache of geometry by spec key. `get` returns cached geometry when its spec stamp (slider values) matches and it still covers the view, else recomputes while
 * the frame's time budget lasts and otherwise returns the stale geometry (marking the frame incomplete).
 */
export class GeometryCache {
  #entries = new Map();

  /**
   * Command. Geometry for a spec in view `b`, recomputing if needed and allowed (mutates the cache). Geometry made while
   * the spec's slider values are changing (or `live`) is coarse; it is recomputed fine once the values rest and `live` is off.
   *
   * @param {object} spec
   * @param {object} b - current view bounds
   * @param {boolean} allowCompute - false once the frame's budget is spent
   * @param {boolean} [live] - an animation is running: coarse geometry is fresh enough
   * @returns {{geom: {lines: Float64Array[], fills: Float64Array[]}|null, fresh: boolean, ms: number}}
   */
  get(spec, b, allowCompute, live = false) {
    const entry = this.#entries.get(spec.key);
    if (entry && entry.stamp === spec.stamp && covers(entry.bounds, b) && (live || !entry.coarse)) { entry.used = true; return {geom: entry.geom, fresh: true, ms: 0}; }
    if (!allowCompute) {
      if (entry) entry.used = true;
      return {geom: entry?.geom ?? null, fresh: false, ms: 0};
    }
    const coarse = live || (entry !== undefined && entry.stamp !== spec.stamp);
    const start = performance.now();
    const bounds = padBounds(b);
    if (coarse) bounds.leafPx = LIVE_LEAF_PX;
    const geom = computeGeometry(spec, bounds);
    const ms = performance.now() - start;
    this.#entries.set(spec.key, {geom, bounds, stamp: spec.stamp, used: true, coarse, ms});
    return {geom, fresh: true, ms};
  }

  /**
   * Query. The last compute time of a spec's geometry (0 when never computed), to order cheap work before dear work.
   *
   * @param {object} spec
   * @returns {number} milliseconds
   */
  costOf(spec) {
    return this.#entries.get(spec.key)?.ms ?? 0;
  }

  /** Query. Whether any cached geometry is coarse and waiting to be refined. */
  hasCoarse() {
    return [...this.#entries.values()].some(entry => entry.coarse);
  }

  /** Command. Drops entries not used since the last sweep (call once per frame after drawing). */
  sweep() {
    for (const [key, entry] of this.#entries) {
      if (!entry.used) this.#entries.delete(key);
      else entry.used = false;
    }
  }

  /** Command. Forgets everything (e.g. after a settings change that alters every plot). */
  clear() {
    this.#entries.clear();
  }
}
