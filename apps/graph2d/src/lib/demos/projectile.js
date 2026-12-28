/**
 * Demo "Projectile motion": a ball thrown from height h at speed v and angle alpha on a planet with gravity g.
 *
 * The trajectory is parametric in t over [0, 1] with the real time scaled by the flight time T, so its domain never
 * needs a slider. The ball moves by a looping slider p (fraction of the flight), with its velocity arrows.
 */
import {expr, slider, note, dot, ink, group, arrow} from './helpers.js';

const GREEN = '#388c46';
const BLUE = '#2d70b3';
const RED = '#c74440';
const PURPLE = '#6042a6';
const GROUND = '#388c46';
const ARROW_SCALE = '0.4';  // graph units per m/s, so a 25 m/s throw has a 10 unit arrow on a view 80 units wide
const ARROW_HEAD = 1.8;  // graph units: sized for that view
const ARROW_HALF_WIDTH = 0.7;
const FLIGHT_SPEED = 0.35;  // slider speed of the ball

/** Rows that define the physics (each shows its value in the list). */
const physics = () => group('physics', 'Launch and results', [
  slider('v', 25, 0, 50, {step: 0.5}),
  slider('\\alpha', 55, 0, 90, {step: 1}),
  slider('g', 9.81, 1, 25, {step: 0.01}),
  slider('h', 2, 0, 20, {step: 0.5}),
  expr('v_x=v\\cos\\alpha', GREEN),
  expr('v_y=v\\sin\\alpha', BLUE),
  expr('T=\\frac{v_y+\\sqrt{v_y^2+2gh}}{g}', PURPLE),
  expr('R=v_xT', PURPLE),
  expr('H=h+\\frac{v_y^2}{2g}', PURPLE),
  expr('t_a=\\frac{v_y}{g}', PURPLE),
]);

/** The moving ball, its clock and its velocity arrows. */
const ball = () => group('ball', 'Ball and velocity', [
  slider('p', 0, 0, 1, {step: 0.001, playing: true, speed: FLIGHT_SPEED, loop: 'forward'}),
  expr('b_t=pT', PURPLE),
  expr('b_x=v_xb_t', PURPLE),
  expr('b_y=h+v_yb_t-\\frac{g}{2}b_t^2', PURPLE),
  expr('b_v=v_y-gb_t', PURPLE),
  ink('\\left(b_x,b_yt\\right)', '#9aa0ad', 1.5, {lineStyle: 'dotted'}),
  ...arrow('x', 'b_x', 'b_y', `${ARROW_SCALE}v_x`, '0', GREEN, {headLength: ARROW_HEAD, headHalfWidth: ARROW_HALF_WIDTH}),
  ...arrow('y', 'b_x', 'b_y', '0', `${ARROW_SCALE}b_v`, BLUE, {headLength: ARROW_HEAD, headHalfWidth: ARROW_HALF_WIDTH}),
  ...arrow('v', 'b_x', 'b_y', `${ARROW_SCALE}v_x`, `${ARROW_SCALE}b_v`, RED, {headLength: ARROW_HEAD, headHalfWidth: ARROW_HALF_WIDTH, width: 4}),
  expr('\\left(b_x,b_y\\right)', RED, {pointSize: 18, lineOpacity: 1}),
]);

/** The path, ground and key points. */
const path = () => group('path', 'Path and landmarks', [
  expr('y\\le0', GROUND, {fillOpacity: 0.16, lineWidth: 2, lineOpacity: 0.7}),
  ink('\\left(v_xTt,h+v_yTt-\\frac{g}{2}T^2t^2\\right)', RED, 3, {lineStyle: 'dashed', lineOpacity: 0.55}),
  dot('\\left(0,h\\right)', PURPLE, 'launch', {pointSize: 11}),
  expr('\\left(v_xt_a,H\\right)', GREEN, {pointSize: 12, pointStyle: 'open'}),
  ink('\\left(v_xt_at,H\\right)', GREEN, 1.5, {lineStyle: 'dotted'}),
  dot('\\left(R,0\\right)', BLUE, '', {pointSize: 12, pointStyle: 'open'}),
]);

export default {
  id: 'projectile',
  title: 'Projectile motion',
  blurb: 'Throw a ball: change speed, angle, gravity and height and watch the arc, apex, range and velocity vectors.',
  build: () => ({
    title: 'Projectile motion',
    settings: {degrees: true},
    viewport: {xmin: -8, xmax: 72, ymin: -6, ymax: 44},
    items: [
      note('Distances in metres, speeds in m/s, angles in degrees. Green arrow: horizontal velocity (never changes). Blue arrow: vertical velocity (gravity shrinks it, then reverses it). Red arrow: the real velocity. The hollow green dot is the apex (its height is H); the hollow blue dot is the landing point (R, 0), labelled with its coordinates.'),
      ...physics(),
      ...ball(),
      ...path(),
      note('Gravity g in m/s²: Moon 1.62, Mars 3.71, Earth 9.81, Jupiter 24.8. Drag p to scrub the flight by hand; zoom out for the Moon or Mars, whose arcs are much larger.'),
    ],
  }),
};
