/**
 * Draw operations for plotted items: region fills, curves, points, polygons and their labels, in screen coordinates.
 */
import {inkForMode} from '../state/palette.js';

const SELECTED_EXTRA_WIDTH = 1;  // px: the selected row's curves draw a little heavier, so the eye finds them
const DASH = [10, 7];  // px dash and gap for dashed curves and strict-inequality edges, at the default 2.5 px width
const DOT = [0.01, 6];  // a round-capped dot every 6 px for dotted curves
const DRAG_HALO_SCALE = 2.1;  // a draggable point's soft halo radius relative to the point
const DRAG_HALO_OPACITY = 0.22;
const POLYGON_FILL_OPACITY = 0.2;
const LABEL_OFFSET = 10;  // px from a point to its label
const LABEL_SIZE = 14;  // px: point labels read like annotations, larger than axis numbers
const POINT_LINE_WIDTH_SCALE = 0.3;  // open circles and crosses: stroke width relative to the point size

/**
 * Pure function. World polylines to screen polylines.
 *
 * @param {Float64Array[]} lines
 * @param {{zoom: number, panX: number, panY: number, aspect: number}} view
 * @returns {Float64Array[]}
 * @example toScreen([new Float64Array([0, 0, 1, 1])], {zoom: 10, panX: 5, panY: 5, aspect: 1})[0] // Float64Array [5, 5, 15, -5]
 */
export function toScreen(lines, view) {
  const ky = view.zoom * view.aspect;
  return lines.map(line => {
    const out = new Float64Array(line.length);
    for (let i = 0; i < line.length; i += 2) {
      out[i] = view.panX + line[i] * view.zoom;
      out[i + 1] = view.panY - line[i + 1] * ky;
    }
    return out;
  });
}

/**
 * Pure function. Dash pattern for a line style, scaled with the line width.
 *
 * @param {'solid'|'dashed'|'dotted'} style
 * @param {number} width
 * @returns {number[]|null}
 * @example dashFor('dashed', 2.5) // [10, 7]
 * @example dashFor('solid', 2.5) // null
 */
export function dashFor(style, width) {
  const DEFAULT_WIDTH = 2.5;  // the patterns above are tuned for this width
  const k = width / DEFAULT_WIDTH;
  if (style === 'dashed') return DASH.map(v => v * k);
  if (style === 'dotted') return [DOT[0], DOT[1] * k];
  return null;
}

/**
 * Pure function. Whether an inequality operator is strict (its boundary is drawn dashed, as in print).
 *
 * @param {string|null} op
 * @returns {boolean}
 * @example isStrict('<') // true
 * @example isStrict('<=') // false
 */
export const isStrict = op => op === '<' || op === '>';

/**
 * Pure function. The style a spec draws with: its item's style, or its table column's.
 *
 * @param {object} spec
 * @param {Map<string, object>} itemsById
 * @returns {object} {color, lineStyle, lineWidth, lineOpacity, fillOpacity, pointStyle, pointSize, lines, label}
 * @example styleOf({itemId: 'a', color: '#f00'}, new Map([['a', {lineWidth: 3}]])).lineWidth // 3
 */
export function styleOf(spec, itemsById) {
  const item = itemsById.get(spec.itemId) ?? {};
  const column = spec.columnId && item.columns?.find(c => c.id === spec.columnId);
  return {lineStyle: 'solid', lineWidth: 2.5, lineOpacity: 0.9, fillOpacity: 0.25, pointStyle: 'point', pointSize: 9, label: null, ...item, ...column, color: spec.color ?? column?.color ?? item.color};
}

/**
 * Pure function. Draw operations for all plots, in paint order: fills, then curves, then polygons, points and labels.
 *
 * @param {object[]} specs - engine PlotSpecs
 * @param {Map<string, object>} geoms - geometry by spec key
 * @param {Map<string, object>} itemsById - document items (for styles)
 * @param {object} view
 * @param {object} ctx - {dark, colors: {text, paper, font}, selectedId, formatPoint(x, y) -> string}
 * @returns {object[]}
 * @example plotScene([], new Map(), new Map(), {zoom: 1, panX: 0, panY: 0, aspect: 1}, {dark: false, colors: {}}) // []
 */
export function plotScene(specs, geoms, itemsById, view, ctx) {
  const fills = [], curves = [], shapes = [], points = [], labels = [];
  const ink = hex => inkForMode(hex, ctx.dark, ctx.colors.text);
  for (const spec of specs) {
    const style = styleOf(spec, itemsById);
    const color = ink(style.color);
    const width = style.lineWidth + (spec.itemId === ctx.selectedId ? SELECTED_EXTRA_WIDTH : 0);
    const geom = geoms.get(spec.key);
    if (geom?.fills.length) fills.push({op: 'fill', rings: toScreen(geom.fills, view), fill: color, opacity: style.fillOpacity});
    if (geom?.lines.length) {
      const strict = spec.type === 'explicit' ? isStrict(spec.ineq) : spec.type === 'implicit' && spec.conds.some(c => isStrict(c.op));
      const lineStyle = strict ? 'dashed' : style.lineStyle;
      if (width > 0) curves.push({op: 'path', polylines: toScreen(geom.lines, view), stroke: color, width, opacity: style.lineOpacity, dash: dashFor(lineStyle, width)});
    }
    if (spec.type === 'polygon' && spec.points.length > 1) {
      const ring = toScreen([Float64Array.from(spec.points.flat())], view)[0];
      shapes.push({op: 'fill', rings: [ring], fill: color, opacity: style.fillOpacity ?? POLYGON_FILL_OPACITY});
      if (width > 0) shapes.push({op: 'path', polylines: [Float64Array.from([...ring, ring[0], ring[1]])], stroke: color, width, opacity: style.lineOpacity, dash: dashFor(style.lineStyle, width)});
    }
    if (spec.type === 'points') pointOps(spec, style, color, view, ctx, points, labels, curves);
  }
  return [...fills, ...curves, ...shapes, ...points, ...labels];
}

/**
 * Command (appends to the given lists). Draw operations for a points spec: optional connecting lines, the markers,
 * drag halos and labels.
 *
 * @param {object} spec
 * @param {object} style
 * @param {string} color
 * @param {object} view
 * @param {object} ctx
 * @param {object[]} points - marker ops (appended)
 * @param {object[]} labels - label ops (appended)
 * @param {object[]} curves - connecting-line ops (appended)
 */
function pointOps(spec, style, color, view, ctx, points, labels, curves) {
  const r = style.pointSize / 2;
  const screen = spec.points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .map(([x, y], i) => [view.panX + x * view.zoom, view.panY - y * view.zoom * view.aspect, i, x, y]);
  if (style.lines && screen.length > 1) {
    curves.push({op: 'path', polylines: [Float64Array.from(screen.flatMap(p => [p[0], p[1]]))], stroke: color, width: style.lineWidth, opacity: style.lineOpacity, dash: dashFor(style.lineStyle, style.lineWidth)});
  }
  if (style.pointStyle === 'none') return;
  for (const [x, y, i, wx, wy] of screen) {
    if (spec.drag) points.push({op: 'circle', x, y, r: r * DRAG_HALO_SCALE, fill: color, stroke: null, width: 0, opacity: DRAG_HALO_OPACITY});
    if (style.pointStyle === 'open') points.push({op: 'circle', x, y, r: r - r * POINT_LINE_WIDTH_SCALE / 2, fill: ctx.colors.paper, stroke: color, width: r * POINT_LINE_WIDTH_SCALE * 2});
    else if (style.pointStyle === 'cross') points.push({op: 'cross', x, y, r: r * 0.8, stroke: color, width: r * POINT_LINE_WIDTH_SCALE * 2});
    else points.push({op: 'circle', x, y, r, fill: color, stroke: null, width: 0});
    const text = spec.labels?.[i] ?? (style.label?.show ? (style.label.text || ctx.formatPoint(wx, wy)) : null);
    if (text) labels.push({op: 'text', x: x + LABEL_OFFSET, y: y - LABEL_OFFSET, text, sup: null, font: ctx.colors.font, size: LABEL_SIZE, color, halo: ctx.colors.paper, align: 'left', baseline: 'bottom'});
  }
}
