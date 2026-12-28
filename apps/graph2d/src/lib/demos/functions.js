/**
 * Demo "Function zoo": nine small cells on one sheet, each showing a different kind of row the calculator accepts:
 * piecewise, lists, a Taylor series, a derivative pair, floor / abs / sign, sin(1/x) and tan, sinc and a Gaussian,
 * an implicit curve and a parametric heart.
 *
 * Cell (cx, cy) is a panel with centre (cx, cy). A row inside it is written in u = x - cx (and y relative to cy), so each
 * cell reads like an ordinary graph. Panel backgrounds are fills; curves are drawn over them.
 */
import {expr, slider, note, group, ink} from './helpers.js';

const BLUE = '#2d70b3';
const RED = '#c74440';
const GREEN = '#388c46';
const PURPLE = '#6042a6';
const ORANGE = '#fa7e19';
const TEAL = '#1d8a8a';
const MAGENTA = '#b8337a';
const GREY = '#7d8494';
const PANEL = '#f1f4f9';
const AXIS = '#c9cfdb';
const CELL_HALF_WIDTH = 3.8;  // a cell is 7.6 wide and 4.6 high on a 24 by 15 sheet, with 0.4 between cells
const CELL_HALF_HEIGHT = 2.3;
const CELL_X = [-8, 0, 8];
const CELL_Y = [5, 0, -5];
const CAPTION_DOT = 3;  // px: the caption's bullet
const TAYLOR_SPEED = 0.25;
const HEART_SCALE = 0.13;  // the classic heart curve spans about 32 by 30 units: this fits it into a cell
const HEART_LIFT = 0.3;  // the heart's visual centre is a little above its parametric centre

/**
 * Pure function. `v - c` written so a negative centre reads `v+|c|`.
 *
 * @param {string} v
 * @param {number} c
 * @returns {string}
 * @example offset('x', 8) // 'x-8'
 * @example offset('y', -5) // 'y+5'
 * @example offset('x', 0) // 'x'
 */
const offset = (v, c) => (c === 0 ? v : c > 0 ? `${v}-${c}` : `${v}+${-c}`);

/**
 * Pure function. The geometry of one cell: its centre, LaTeX for u and for the height base, the x domain and the
 * rows every cell shares (background, axes, caption bullet).
 *
 * @param {number} column - 0, 1 or 2 (left to right)
 * @param {number} row - 0, 1 or 2 (top to bottom)
 * @param {string} caption
 * @param {string} color - the cell's accent colour
 * @returns {{cx: number, cy: number, u: string, base: string, domain: object, shared: object[]}}
 * @example cell(1, 1, 'abs', '#000').u // '\\left(x\\right)'
 * @example cell(0, 0, 'abs', '#000').base // '5+'
 */
function cell(column, row, caption, color) {
  const cx = CELL_X[column], cy = CELL_Y[row];
  const u = `\\left(${offset('x', cx)}\\right)`, v = `\\left(${offset('y', cy)}\\right)`;
  const within = `\\left\\{\\left|${u}\\right|\\le${CELL_HALF_WIDTH}\\right\\}`;
  const shared = [
    expr(`${v}^2\\le${CELL_HALF_HEIGHT}^2${within}`, PANEL, {fillOpacity: 1, lineWidth: 0}),
    ink(`y=${cy}${within}`, AXIS, 1.5),
    ink(`x=${cx}\\left\\{\\left|${v}\\right|\\le${CELL_HALF_HEIGHT}\\right\\}`, AXIS, 1.5),
    expr(`\\left(${cx - CELL_HALF_WIDTH + 0.2},${cy + CELL_HALF_HEIGHT - 0.55}\\right)`, color, {pointSize: CAPTION_DOT, lineOpacity: 1, label: {show: true, text: caption}}),
  ];
  return {cx, cy, u, base: cy === 0 ? '' : `${cy}+`, domain: {min: String(cx - CELL_HALF_WIDTH), max: String(cx + CELL_HALF_WIDTH)}, shared};
}

/**
 * Pure function. A cell's rows in a folder: the shared panel rows, then the cell's own.
 *
 * @param {string} id
 * @param {string} title
 * @param {{shared: object[]}} c
 * @param {object[]} rows
 * @returns {object[]}
 * @example cellGroup('a', 'A', cell(0, 0, 'a', '#000'), []).length // 5
 */
const cellGroup = (id, title, c, rows) => group(id, title, [...c.shared, ...rows], true);

/**
 * Pure function. A restriction that hides a curve wherever its height leaves the cell.
 *
 * @param {string} height - LaTeX of the curve's height above the cell centre
 * @returns {string}
 * @example clip('0.6\\tan u') // '\\left\\{\\left|0.6\\tan u\\right|\\le2.3\\right\\}'
 */
const clip = height => `\\left\\{\\left|${height}\\right|\\le${CELL_HALF_HEIGHT}\\right\\}`;

/** Piecewise: three formulas on three stretches, with jumps. */
function piecewise() {
  const c = cell(0, 0, 'piecewise', BLUE);
  const {u, base, domain} = c;
  return cellGroup('piecewise', 'Piecewise', c, [
    ink(`y=${base}\\left\\{${u}<-1.5:1.5,${u}<1.5:${u}^2-1,2.5-1.2${u}\\right\\}`, BLUE, 3.5, {domain}),
  ]);
}

/** Lists: a family of lines from one row, and a list of points from a comprehension. */
function lists() {
  const c = cell(1, 0, 'lists', ORANGE);
  const {u, base, domain, cx, cy} = c;
  return cellGroup('lists', 'Lists', c, [
    ink(`y=${base}\\left[-0.6,-0.3,0,0.3,0.6\\right]${u}`, GREY, 1.5, {domain, lineOpacity: 0.7}),
    expr(`\\left[\\left(${cx}+0.38n-3.9,${cy}+1.8\\sin\\left(0.55n\\right)\\right)\\operatorname{for}n=\\left[1...20\\right]\\right]`, ORANGE, {pointSize: 9, lineOpacity: 1}),
  ]);
}

/** A Taylor series of sin with a slider for the number of terms. */
function taylor() {
  const c = cell(2, 0, 'Taylor series of sin', GREEN);
  const {u, base, domain} = c;
  return cellGroup('taylor', 'Taylor series', c, [
    slider('m', 1, 0, 9, {step: 1, playing: true, speed: TAYLOR_SPEED, loop: 'pingpong'}),
    expr('T\\left(w\\right)=\\sum_{n=0}^{m}\\frac{\\left(-1\\right)^nw^{2n+1}}{\\left(2n+1\\right)!}', GREEN, {hidden: true}),
    ink(`y=${base}\\sin${u}`, GREY, 2, {domain, lineStyle: 'dashed'}),
    ink(`y=${base}T${u}${clip(`T${u}`)}`, GREEN, 3.5, {domain}),
  ]);
}

/** A function and its derivative from f'(x). */
function derivative() {
  const c = cell(0, 1, 'a function and f\u2032', PURPLE);
  const {u, base, domain} = c;
  return cellGroup('derivative', 'Derivative pair', c, [
    expr('q\\left(w\\right)=0.1w^3-0.7w', PURPLE, {hidden: true}),
    ink(`y=${base}q${u}${clip(`q${u}`)}`, PURPLE, 3.5, {domain}),
    ink(`y=${base}q'${u}${clip(`q'${u}`)}`, RED, 2.5, {domain, lineStyle: 'dashed'}),
  ]);
}

/** floor, abs and sign. */
function steps() {
  const c = cell(1, 1, 'floor, abs, sign', TEAL);
  const {u, base, domain} = c;
  return cellGroup('steps', 'Floor, abs, sign', c, [
    ink(`y=${base}0.5\\left\\lfloor${u}\\right\\rfloor`, BLUE, 3, {domain}),
    ink(`y=${base}0.5\\left|${u}\\right|`, RED, 3, {domain}),
    ink(`y=${base}\\operatorname{sign}\\left(${u}\\right)`, GREEN, 3, {domain}),
  ]);
}

/** Wild behaviour near zero and at asymptotes. */
function wild() {
  const c = cell(2, 1, 'sin(1/x) and tan', MAGENTA);
  const {u, base, domain} = c;
  return cellGroup('wild', 'sin(1/x) and tan', c, [
    ink(`y=${base}1.6\\sin\\left(\\frac{1}{${u}}\\right)`, MAGENTA, 2, {domain}),
    ink(`y=${base}0.6\\tan${u}${clip(`0.6\\tan${u}`)}`, TEAL, 3, {domain}),
  ]);
}

/** sinc and a Gaussian. */
function bumps() {
  const c = cell(0, 2, 'sinc and a Gaussian', ORANGE);
  const {u, base, domain} = c;
  return cellGroup('bumps', 'Sinc and Gaussian', c, [
    ink(`y=${base}\\frac{0.7\\sin\\left(3${u}\\right)}{${u}}${clip(`\\frac{0.7\\sin\\left(3${u}\\right)}{${u}}`)}`, ORANGE, 3, {domain}),
    ink(`y=${base}2e^{-${u}^2}`, BLUE, 2.5, {domain, lineStyle: 'dashed'}),
  ]);
}

/** An implicit curve (an elliptic curve). */
function implicit() {
  const c = cell(1, 2, 'implicit: y\u00b2 = x\u00b3 - x', RED);
  const {cx, cy} = c;
  const w = `\\left(${offset('x', cx + 0.4)}\\right)`;
  return cellGroup('implicit', 'Implicit curve', c, [
    ink(`\\left(${offset('y', cy)}\\right)^2=${w}^3-${w}\\left\\{${w}\\le1.9\\right\\}`, RED, 3.5),
  ]);
}

/** A parametric heart. */
function heart() {
  const c = cell(2, 2, 'parametric heart', MAGENTA);
  const {cx, cy} = c;
  const x = `16\\sin^3t`, y = `13\\cos t-5\\cos\\left(2t\\right)-2\\cos\\left(3t\\right)-\\cos\\left(4t\\right)`;
  return cellGroup('heart', 'Parametric heart', c, [
    expr(`\\left(${cx}+${HEART_SCALE}\\left(${x}\\right),${cy + HEART_LIFT}+${HEART_SCALE}\\left(${y}\\right)\\right)`, MAGENTA, {lineWidth: 3.5, lineOpacity: 1, fillOpacity: 0, domain: {min: '0', max: '2\\pi'}}),
  ]);
}

export default {
  id: 'functions',
  title: 'Function zoo',
  blurb: 'Nine kinds of rows on one sheet: piecewise, lists, Taylor series, derivatives, steps, wild functions, implicit and parametric curves.',
  build: () => ({
    title: 'Function zoo',
    settings: {grid: false, minorGrid: false, axes: false, axisNumbers: false},
    viewport: {xmin: -12, xmax: 12, ymin: -7.5, ymax: 7.5},
    items: [
      note('Each cell is an ordinary graph moved to its own corner of the sheet (the rows subtract the cell centre from x and y). Open a folder to see how the row is written. The Taylor cell grows by itself: slider m is the number of terms, and the green curve hugs sin x for longer with every term.'),
      ...piecewise(),
      ...lists(),
      ...taylor(),
      ...derivative(),
      ...steps(),
      ...wild(),
      ...bumps(),
      ...implicit(),
      ...heart(),
    ],
  }),
};
