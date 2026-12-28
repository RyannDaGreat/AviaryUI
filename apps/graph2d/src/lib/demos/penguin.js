/**
 * Demo "Penguin": an original penguin drawn only from shaded regions (ellipses, wedges, tents) and a few strokes.
 *
 * The app paints all fills in row order first, then all outlines, so every region here is a fill with no outline and
 * "later rows paint over earlier ones" is the whole drawing model. Order: sky, sun, clouds, mountains, sea, ice,
 * then the penguin back to front (shadow, flippers, body, belly, head, face, eyes, beak, scarf, feet), then snow.
 */
import {fill, group, expr} from './helpers.js';

const INK = '#1f2430';
const FLIPPER = '#313a4d';
const WHITE = '#ffffff';
const BELLY_SHADE = '#dfe8f2';
const ORANGE = '#fa7e19';
const ORANGE_DARK = '#e0600a';
const BLUE = '#2d70b3';
const BLUE_LIGHT = '#8fb8e0';
const EYE_SHINE = '#ffffff';
const CHEEK = '#ffb3a7';

const ROUND = 3;  // decimals kept in generated LaTeX numbers

/**
 * Pure function. A number as LaTeX with no exponent and no trailing zeros.
 *
 * @param {number} value
 * @returns {string}
 * @example num(1.50) // '1.5'
 * @example num(-0.0004) // '0'
 */
const num = value => String(+value.toFixed(ROUND));

/**
 * Pure function. `v - h` written so a negative h reads `v+|h|`.
 *
 * @param {string} v - variable
 * @param {number} h - centre
 * @returns {string}
 * @example shifted('x', -2) // 'x+2'
 * @example shifted('y', 0) // 'y'
 */
const shifted = (v, h) => (h === 0 ? v : h > 0 ? `${v}-${num(h)}` : `${v}+${num(-h)}`);

/**
 * Pure function. An ellipse region, optionally rotated. `a` is the semi-axis along the direction `degrees`
 * (counter-clockwise from +x), `b` the one across it.
 *
 * @param {number} h - centre x
 * @param {number} k - centre y
 * @param {number} a
 * @param {number} b
 * @param {number} [degrees]
 * @returns {string} LaTeX of the inequality
 * @example ellipse(1, 2, 3, 1) // '\\frac{\\left(x-1\\right)^2}{9}+\\frac{\\left(y-2\\right)^2}{1}\\le1'
 */
function ellipse(h, k, a, b, degrees = 0) {
  const dx = shifted('x', h), dy = shifted('y', k);
  if (degrees === 0) return `\\frac{\\left(${dx}\\right)^2}{${num(a * a)}}+\\frac{\\left(${dy}\\right)^2}{${num(b * b)}}\\le1`;
  const c = Math.cos(degrees * Math.PI / 180), s = Math.sin(degrees * Math.PI / 180);
  const along = `${num(c)}\\left(${dx}\\right)+${num(s)}\\left(${dy}\\right)`;
  const across = `-${num(s)}\\left(${dx}\\right)+${num(c)}\\left(${dy}\\right)`;
  return `\\frac{\\left(${along}\\right)^2}{${num(a * a)}}+\\frac{\\left(${across}\\right)^2}{${num(b * b)}}\\le1`;
}

/**
 * Pure function. An opaque ellipse fill.
 *
 * @example blob(0, 0, 1, 1, WHITE).latex.endsWith('\\le1') // true
 */
const blob = (h, k, a, b, color, degrees = 0, extra = {}) => fill(ellipse(h, k, a, b, degrees), color, extra);

/**
 * Pure function. A puffy cloud: four overlapping white ellipses on a flat base.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} size - 1 is about 3.6 wide
 * @returns {object[]}
 * @example cloud(0, 0, 1).length // 4
 */
const cloud = (cx, cy, size) => [
  blob(cx - 0.9 * size, cy, 0.8 * size, 0.42 * size, WHITE),
  blob(cx + 0.9 * size, cy, 0.85 * size, 0.4 * size, WHITE),
  blob(cx - 0.25 * size, cy + 0.28 * size, 0.85 * size, 0.55 * size, WHITE),
  blob(cx + 0.55 * size, cy + 0.2 * size, 0.6 * size, 0.45 * size, WHITE),
];

/**
 * Pure function. A mountain: a tent-shaped region with a snow cap.
 *
 * @param {number} peakX
 * @param {number} peakY
 * @param {number} slope - steepness (y drop per x unit)
 * @param {string} rock
 * @param {number} capDepth - how far down the snow reaches
 * @returns {object[]}
 * @example mountain(0, 2, 1, '#aaa', 1).length // 2
 */
function mountain(peakX, peakY, slope, rock, capDepth) {
  const tent = `${num(peakY)}-${num(slope)}\\left|${shifted('x', peakX)}\\right|`;
  return [
    fill(`y\\le${tent}`, rock),
    fill(`${num(peakY - capDepth)}+0.12\\sin\\left(5x\\right)\\le y\\le${tent}`, WHITE),
  ];
}

/**
 * Pure function. A toe-line: a short dark-orange stroke between two feet toes.
 *
 * @example toe(1, 2, 3, 4).latex.includes('t') // true
 */
const toe = (x0, y0, x1, y1) => expr(`\\left(${num(x0)}+${num(x1 - x0)}t,${num(y0)}+${num(y1 - y0)}t\\right)`, ORANGE_DARK, {lineWidth: 3, lineOpacity: 1, fillOpacity: 0, domain: {min: '0', max: '1'}});

/** The sky, sun, clouds, mountains, sea and ice. */
const scenery = () => group('scene', 'Sky, sea and ice', [
  ...[
    ['y\\le5', '#b4d8ef'], ['y\\le3.8', '#c1e0f3'], ['y\\le2.6', '#cfe7f6'], ['y\\le1.4', '#ddeff9'], ['y\\le0.2', '#e9f5fc'],
  ].map(([latex, color]) => fill(latex, color)),
  fill('\\left(x-5.9\\right)^2+\\left(y-3.5\\right)^2\\le2.2^2', WHITE, {fillOpacity: 0.3}),
  fill('\\left(x-5.9\\right)^2+\\left(y-3.5\\right)^2\\le1.6^2', WHITE, {fillOpacity: 0.45}),
  fill('\\left(x-5.9\\right)^2+\\left(y-3.5\\right)^2\\le1.05^2', '#ffd24d'),
  ...cloud(-4.9, 3.7, 0.75),
  ...cloud(2.7, 4.35, 0.5),
  ...mountain(-5.3, 1.9, 0.9, '#a8c9e3', 1.1),
  ...mountain(5.0, 1.2, 0.75, '#b9d6ec', 0.9),
  ...mountain(-1.9, 0.35, 0.85, '#c7dff0', 0.55),
  fill('y\\le-2.5', '#7fbbe2'),
  fill('y\\le-2.78+0.1\\sin\\left(3x+1\\right)', '#6eaedb'),
  fill('y\\le-3.05+0.1\\sin\\left(2x\\right)', '#5d9fd1'),
  fill('y\\le-3.3+0.1\\sin\\left(1.3x+1\\right)', '#f4fafe'),
  fill('y\\le-4.05+0.12\\sin\\left(0.9x\\right)', '#dcedf8'),
  fill('y\\le-4.65', '#c9e3f2'),
  blob(-5.2, -3.7, 1.5, 0.16, '#e1f0f9'),
  blob(5.4, -3.85, 1.7, 0.17, '#e1f0f9'),
  blob(0.4, -3.55, 3.3, 0.27, '#d7eaf6'),
], true);

const SCARF_BAND = '\\left|y-\\left(0.95-0.13x^2\\right)\\right|\\le0.3';
const SCARF_STRIPE_X = [-1.7, -0.7, 0.3, 1.3];

/** The penguin, back to front. */
const body = () => [
  ...group('flippers', 'Flippers', [
    blob(-2.7, 0.55, 1.5, 0.44, FLIPPER, 70),
    blob(2.7, 0.55, 1.5, 0.44, FLIPPER, 110),
  ], true),
  ...group('torso', 'Body and belly', [
    blob(0, -0.1, 2.5, 3.1, INK),
    blob(0.12, -0.7, 1.82, 2.45, BELLY_SHADE),
    blob(-0.08, -0.62, 1.72, 2.36, WHITE),
  ], true),
  ...group('head', 'Head, face and beak', [
    blob(0, 2.6, 1.75, 1.55, INK),
    blob(-0.72, 2.3, 0.78, 0.84, WHITE),
    blob(0.72, 2.3, 0.78, 0.84, WHITE),
    blob(-1.3, 1.8, 0.3, 0.19, CHEEK, 0, {fillOpacity: 0.85}),
    blob(1.3, 1.8, 0.3, 0.19, CHEEK, 0, {fillOpacity: 0.85}),
    blob(-0.66, 2.66, 0.28, 0.32, INK),
    blob(0.66, 2.66, 0.28, 0.32, INK),
    blob(-0.58, 2.78, 0.1, 0.11, EYE_SHINE),
    blob(0.74, 2.78, 0.1, 0.11, EYE_SHINE),
    fill('1.5+1.3\\left|x\\right|\\le y\\le2.35', ORANGE_DARK),
    fill('1.82+1.3\\left|x\\right|\\le y\\le2.5', ORANGE),
  ], true),
  ...group('scarf', 'Scarf', [
    fill(`${SCARF_BAND}\\left\\{\\frac{x^2}{6.2}+\\frac{\\left(y+0.1\\right)^2}{9.6}\\le1\\right\\}`, BLUE),
    ...SCARF_STRIPE_X.map(x0 => fill(`\\left|x-${num(x0)}\\right|\\le0.17\\left\\{${SCARF_BAND}\\right\\}`, BLUE_LIGHT)),
    blob(1.0, 0.15, 0.85, 0.33, BLUE, 98),
    blob(1.0, -0.15, 0.2, 0.34, BLUE_LIGHT, 98, {fillOpacity: 0.7}),
  ], true),
  ...group('feet', 'Feet', [
    blob(-1.1, -3.45, 1.0, 0.42, ORANGE),
    blob(1.1, -3.45, 1.0, 0.42, ORANGE),
    toe(-1.45, -3.7, -1.5, -3.38),
    toe(-0.75, -3.7, -0.7, -3.38),
    toe(0.75, -3.7, 0.7, -3.38),
    toe(1.45, -3.7, 1.5, -3.38),
  ], true),
];

const FLAKES_BIG = '[(-7.1,4.4),(-6.3,2.6),(-3.8,4.6),(-2.4,3.2),(-3.7,1.6),(-6.8,0.4),(-5.6,-1.2),(-3.5,-1.9),(3.1,3.2),(3.9,2.0),(4.3,4.4),(3.7,0.9),(7.2,1.9),(6.6,-0.6),(4.8,-1.6),(7.0,-2.1),(-0.2,4.7),(1.3,4.6)]';
const FLAKES_SMALL = '[(-6.6,3.4),(-4.5,2.2),(-1.6,4.0),(3.5,3.9),(5.6,1.3),(6.1,-1.1),(-4.4,-0.4),(2.1,2.6)]';

/** Snow in front of everything (the app paints points last). */
const snow = () => group('snow', 'Falling snow', [
  expr(FLAKES_BIG, WHITE, {pointSize: 9}),
  expr(FLAKES_SMALL, WHITE, {pointSize: 6}),
], true);

export default {
  id: 'penguin',
  title: 'Penguin',
  blurb: 'A penguin on the ice, drawn from nothing but shaded regions: ellipses, wedges and tents.',
  build: () => ({
    title: 'Penguin',
    settings: {grid: false, minorGrid: false, axes: false, axisNumbers: false},
    viewport: {xmin: -8, xmax: 8, ymin: -5, ymax: 5},
    items: [
      {type: 'note', text: 'Every shape is an inequality such as (x-h)^2/a^2 + (y-k)^2/b^2 ≤ 1. Rows paint in order, later rows over earlier ones: edit, reorder or hide any row to change the picture.'},
      ...scenery(),
      ...body(),
      ...snow(),
    ],
  }),
};
