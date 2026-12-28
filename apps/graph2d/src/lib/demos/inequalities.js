/**
 * Demo "Inequality art": a stained-glass window made only of inequalities (nested diamonds |u|+|y| <= r and circles,
 * a sin-lattice, dark lead lines) at the left, and a linear programme at the right: a feasible polygon from three
 * constraints plus x, y >= 0, its corner points, and a sweeping objective line.
 *
 * In `stainedGlass`, u and v stand for x and y measured from the window's centre. Fills are opaque and painted in row
 * order (the app paints all fills first, then all outlines), so the window rows have no outline.
 */
import {expr, fill, slider, note, group, only} from './helpers.js';

const INK = '#1f2430';
const CREAM = '#f6ecd6';
const BLUE = '#2d70b3';
const TEAL = '#1d8a8a';
const ORANGE = '#fa7e19';
const YELLOW = '#ffd24d';
const RED = '#c74440';
const PURPLE = '#6042a6';
const GREEN = '#388c46';
const MAGENTA = '#b8337a';
const WINDOW_HALF = 4.3;  // half the side of the big window
const FRAME = 0.18;  // thickness of the dark frame
const LEAD = 0.045;  // half thickness of the dark lead lines
const DIAMOND_RADII = [4.3, 3.0, 2.1, 1.48];  // each diamond's vertices touch the circle of the same size...
const CIRCLE_RADII = [3.04, 2.12, 1.5];  // ...and each circle touches the sides of the diamond before it (r / sqrt 2)
const LATTICE_FREQUENCY = 2.6;
const CENTRE_DOT = 0.35;
const BIG_WINDOW = {cx: -4.2, cy: 0, scale: 1, rings: [TEAL, BLUE, ORANGE, YELLOW, RED, PURPLE, CREAM], lattice: ['#9fc5e8', '#f2b6a0']};
const SMALL_WINDOW = {cx: 4.3, cy: -2.4, scale: 0.5, rings: [MAGENTA, PURPLE, RED, ORANGE, YELLOW, TEAL, CREAM], lattice: ['#f2b6a0', '#c9b6e4']};

/**
 * Pure function. `v - c` written so a negative centre reads `v+|c|`.
 *
 * @param {string} v
 * @param {number} c
 * @returns {string}
 * @example shift('x', -4.2) // 'x+4.2'
 * @example shift('y', 0) // 'y'
 */
const shift = (v, c) => (c === 0 ? v : c > 0 ? `${v}-${c}` : `${v}+${-c}`);

/**
 * Pure function. A number rounded for LaTeX.
 *
 * @example tidy(1.4999999) // '1.5'
 */
const tidy = value => String(+value.toFixed(3));

/**
 * Pure function. One stained-glass window: a dark frame, cream glass with a sin/cos lattice, rings alternating diamond
 * and circle, dark lead lines, a bright centre.
 *
 * @param {{cx: number, cy: number, scale: number, rings: string[], lattice: string[]}} window - centre, size factor, colours
 * @returns {object[]}
 * @example stainedGlass(BIG_WINDOW).length // 16
 */
function stainedGlass({cx, cy, scale, rings: colors, lattice}) {
  const u = `\\left(${shift('x', cx)}\\right)`, v = `\\left(${shift('y', cy)}\\right)`;
  const k = LATTICE_FREQUENCY / scale;
  const inside = `\\max\\left(\\left|${u}\\right|,\\left|${v}\\right|\\right)`;
  const glass = only(`${inside}\\le${tidy((WINDOW_HALF - FRAME) * scale)}`);
  const diamond = r => `\\left|${u}\\right|+\\left|${v}\\right|\\le${tidy(r * scale)}`;
  const circle = r => `${u}^2+${v}^2\\le${tidy(r * scale)}^2`;
  const shapes = [diamond(DIAMOND_RADII[0]), circle(CIRCLE_RADII[0]), diamond(DIAMOND_RADII[1]), circle(CIRCLE_RADII[1]), diamond(DIAMOND_RADII[2]), circle(CIRCLE_RADII[2]), diamond(DIAMOND_RADII[3])];
  return [
    fill(`${inside}\\le${tidy(WINDOW_HALF * scale)}`, INK),
    fill(`${inside}\\le${tidy((WINDOW_HALF - FRAME) * scale)}`, CREAM),
    fill(`\\sin\\left(${tidy(k)}${u}\\right)\\sin\\left(${tidy(k)}${v}\\right)>0.45${glass}`, lattice[0]),
    fill(`\\cos\\left(${tidy(k)}${u}\\right)\\cos\\left(${tidy(k)}${v}\\right)>0.55${glass}`, lattice[1]),
    ...shapes.map((row, i) => fill(row, colors[i])),
    fill(`\\left|\\left|${u}\\right|-\\left|${v}\\right|\\right|\\le${tidy(LEAD * scale)}${glass}`, INK),
    fill(`\\left|${u}\\right|\\le${tidy(LEAD * scale)}${only(`\\left|${v}\\right|\\le${tidy((WINDOW_HALF - FRAME) * scale)}`)}`, INK),
    fill(`\\left|${v}\\right|\\le${tidy(LEAD * scale)}${only(`\\left|${u}\\right|\\le${tidy((WINDOW_HALF - FRAME) * scale)}`)}`, INK),
    fill(`${u}^2+${v}^2\\le${tidy(CENTRE_DOT * scale)}^2`, YELLOW),
  ];
}

const FEASIBLE = '0\\le y\\left\\{x\\ge0,3x+y\\le18,x+2y\\le11,-x+2y\\le7\\right\\}';
const CORNERS = [['0,0', RED], ['6,0', RED], ['5,3', GREEN], ['2,4.5', RED], ['0,3.5', RED]];

/**
 * Pure function. The linear programme rows: maximise P = 2x + 3y.
 *
 * @returns {object[]}
 * @example linearProgramme().length > 5 // true
 */
function linearProgramme() {
  return [
    expr(FEASIBLE, GREEN, {fillOpacity: 0.28, lineWidth: 0}),
    expr(`y=18-3x${only('0\\le x\\le6')}`, BLUE, {lineWidth: 3, lineOpacity: 1}),
    expr(`y=\\frac{11-x}{2}${only('0\\le x\\le11')}`, ORANGE, {lineWidth: 3, lineOpacity: 1}),
    expr(`y=\\frac{7+x}{2}${only('0\\le x')}`, PURPLE, {lineWidth: 3, lineOpacity: 1}),
    slider('c', 10, 0, 22, {step: 0.1, playing: true, speed: 0.12, loop: 'pingpong'}),
    expr(`y=\\frac{c-2x}{3}${only('0\\le x\\le\\frac{c}{2}')}`, INK, {lineWidth: 3.5, lineOpacity: 1, lineStyle: 'dashed'}),
    expr('P_{max}=\\max\\left(2\\left[0,6,5,2,0\\right]+3\\left[0,0,3,4.5,3.5\\right]\\right)', GREEN),
    ...CORNERS.map(([point, color]) => expr(`\\left(${point}\\right)`, color, {pointSize: 12, lineOpacity: 1, label: {show: true, text: ''}})),
  ];
}

export default {
  id: 'inequalities',
  title: 'Inequality art',
  blurb: 'A stained-glass window drawn with inequalities, and a linear programme with a sweeping objective line.',
  build: () => ({
    title: 'Inequality art',
    settings: {},
    viewport: {xmin: -8.5, xmax: 7.5, ymin: -4.6, ymax: 5.4},
    items: [
      note('Left and bottom right: stained-glass windows made of nothing but inequalities. Diamonds |x|+|y| ≤ r alternate with circles x²+y² ≤ r², a sin x · sin y lattice fills the corners, and dark lead lines are thin bands |x|-|y| ≈ 0. Rows paint in order, so later rows cover earlier ones.'),
      ...group('glass', 'Stained glass', [...stainedGlass(BIG_WINDOW), ...stainedGlass(SMALL_WINDOW)], true),
      note('Top right: a linear programme. Maximise P = 2x + 3y subject to 3x + y ≤ 18 (blue), x + 2y ≤ 11 (orange), -x + 2y ≤ 7 (purple), x ≥ 0 and y ≥ 0. The green polygon is every feasible choice. The dashed line is 2x + 3y = c: slide c up and the line leaves the polygon exactly at the best corner, here (5, 3), where P = 19.'),
      ...group('lp', 'Linear programme', linearProgramme()),
    ],
  }),
};
