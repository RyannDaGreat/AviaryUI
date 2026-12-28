/**
 * Graph paper: minor and major grid lines, the two axes with arrowless ends, tick numbers and axis titles, as draw
 * operations (see draw.js).
 */
import {viewBounds, niceStep, piStep, tickIndices, tickLabel, piLabel} from '../view/viewport.js';

const LABEL_GAP = 4;  // px between an axis and its numbers
const EDGE_PAD = 4;  // px between a number pinned to the paper's edge and that edge
const LABEL_SIZE = 12;  // px: axis numbers, readable at a glance yet smaller than the expression text
const TITLE_SIZE = 13;  // px: axis titles (x label, y label) one step above the numbers
const AXIS_WIDTH = 1.5;  // px: axes read heavier than the major grid's 1 px

/**
 * Pure function. Screen x of world x (no aspect needed on this axis).
 *
 * @param {object} view
 * @param {number} x
 * @returns {number}
 * @example sx({panX: 10, zoom: 2}, 5) // 20
 */
const sx = (view, x) => view.panX + x * view.zoom;

/**
 * Pure function. Screen y of world y.
 *
 * @param {object} view
 * @param {number} y
 * @returns {number}
 * @example sy({panY: 10, zoom: 2, aspect: 1}, 5) // 0
 */
const sy = (view, y) => view.panY - y * view.zoom * view.aspect;

/**
 * Pure function. Crisp 1 px lines: screen coordinates snapped to pixel centres.
 *
 * @param {number} v
 * @returns {number}
 * @example crisp(10.2) // 10.5
 */
const crisp = v => Math.floor(v) + 0.5;

/**
 * Pure function. Grid steps for both axes in a view.
 *
 * @param {object} view
 * @param {object} settings - {piTicksX}
 * @returns {{x: object, y: object}}
 * @example gridSteps({zoom: 45, aspect: 1}, {piTicksX: false}).x.step // 2
 */
export function gridSteps(view, settings) {
  const x = settings.piTicksX ? {...piStep(view.zoom), pi: true} : niceStep(view.zoom);
  const y = niceStep(view.zoom * view.aspect);
  return {x, y};
}

/**
 * Pure function. The draw operations of the graph paper.
 *
 * @param {object} view - {zoom, panX, panY, aspect}
 * @param {number} width - CSS px
 * @param {number} height - CSS px
 * @param {object} settings - {grid, minorGrid, axes, axisNumbers, piTicksX, xLabel, yLabel}
 * @param {object} colors - {paper, minor, major, axis, label, font}
 * @returns {object[]}
 * @example gridScene({zoom: 45, panX: 200, panY: 100, aspect: 1}, 400, 200, {grid: true, minorGrid: true, axes: true, axisNumbers: true}, {paper: '#fff', minor: '#eee', major: '#ccc', axis: '#333', label: '#555', font: 'sans-serif'})[0].op // 'rect'
 */
export function gridScene(view, width, height, settings, colors) {
  const b = viewBounds(view, width, height);
  const steps = gridSteps(view, settings);
  const scene = [{op: 'rect', x: 0, y: 0, w: width, h: height, fill: colors.paper}];
  const verticals = step => tickIndices(b.xmin, b.xmax, step).flatMap(k => { const x = crisp(sx(view, k * step)); return [x, 0, x, height]; });
  const horizontals = step => tickIndices(b.ymin, b.ymax, step).flatMap(k => { const y = crisp(sy(view, k * step)); return [0, y, width, y]; });
  if (settings.grid && settings.minorGrid) scene.push({op: 'lines', coords: [...verticals(steps.x.minor), ...horizontals(steps.y.minor)], stroke: colors.minor, width: 1});
  if (settings.grid) scene.push({op: 'lines', coords: [...verticals(steps.x.step), ...horizontals(steps.y.step)], stroke: colors.major, width: 1});
  const originX = sx(view, 0), originY = sy(view, 0);
  const xAxisVisible = originY >= 0 && originY <= height, yAxisVisible = originX >= 0 && originX <= width;
  if (settings.axes) {
    const coords = [];
    if (xAxisVisible) coords.push(0, originY, width, originY);
    if (yAxisVisible) coords.push(originX, 0, originX, height);
    if (coords.length) scene.push({op: 'lines', coords, stroke: colors.axis, width: AXIS_WIDTH});
  }
  if (settings.axisNumbers) scene.push(...axisNumbers(view, b, steps, width, height, colors));
  if (settings.xLabel) scene.push({op: 'text', x: width - EDGE_PAD, y: Math.min(Math.max(originY, TITLE_SIZE * 2), height - EDGE_PAD) - LABEL_GAP - LABEL_SIZE - LABEL_GAP, text: settings.xLabel, sup: null, font: colors.font, size: TITLE_SIZE, color: colors.axis, halo: colors.paper, align: 'right', baseline: 'bottom'});
  if (settings.yLabel) scene.push({op: 'text', x: Math.min(Math.max(originX, EDGE_PAD), width - EDGE_PAD) + LABEL_GAP * 2, y: EDGE_PAD + LABEL_GAP, text: settings.yLabel, sup: null, font: colors.font, size: TITLE_SIZE, color: colors.axis, halo: colors.paper, align: 'left', baseline: 'top'});
  return scene;
}

/**
 * Pure function. Tick numbers along both axes; when an axis is off screen its numbers stick to the nearest edge.
 *
 * @param {object} view
 * @param {object} b - view bounds
 * @param {object} steps - from gridSteps
 * @param {number} width
 * @param {number} height
 * @param {object} colors
 * @returns {object[]}
 * @example axisNumbers({zoom: 45, panX: 200, panY: 100, aspect: 1}, {xmin: -4.4, xmax: 4.4, ymin: -2.2, ymax: 2.2}, {x: {step: 2, mantissa: 2, exponent: 0}, y: {step: 2, mantissa: 2, exponent: 0}}, 400, 200, {font: 'sans-serif'}).length // 7 (four x numbers, two y numbers, the origin's 0)
 */
export function axisNumbers(view, b, steps, width, height, colors) {
  const out = [];
  const base = {op: 'text', font: colors.font, size: LABEL_SIZE, color: colors.label, halo: colors.paper};
  const originX = sx(view, 0), originY = sy(view, 0);
  const xRow = Math.min(Math.max(originY + LABEL_GAP, EDGE_PAD), height - EDGE_PAD - LABEL_SIZE);
  for (const k of tickIndices(b.xmin, b.xmax, steps.x.step)) {
    if (k === 0) continue;
    const label = steps.x.pi ? {text: piLabel(k, steps.x), exponent: null} : tickLabel(k, steps.x);
    out.push({...base, x: sx(view, k * steps.x.step), y: xRow, text: label.text, sup: label.exponent, align: 'center', baseline: 'top'});
  }
  const leftOfAxis = originX - LABEL_GAP;
  for (const k of tickIndices(b.ymin, b.ymax, steps.y.step)) {
    if (k === 0) continue;
    const label = tickLabel(k, steps.y);
    const pinnedLeft = leftOfAxis < LABEL_SIZE * 2;  // the axis is near or past the left edge: numbers go to its right
    const x = pinnedLeft ? Math.max(originX, 0) + LABEL_GAP + EDGE_PAD * (originX < 0 ? 1 : 0) : Math.min(leftOfAxis, width - EDGE_PAD);
    out.push({...base, x, y: sy(view, k * steps.y.step), text: label.text, sup: label.exponent, align: pinnedLeft ? 'left' : 'right', baseline: 'middle'});
  }
  if (originX > 0 && originX < width && originY > 0 && originY < height) {
    out.push({...base, x: originX - LABEL_GAP, y: originY + LABEL_GAP, text: '0', sup: null, align: 'right', baseline: 'top'});
  }
  return out;
}
