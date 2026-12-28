/**
 * Demo "Lissajous & harmonographs": on the left a Lissajous curve (x = sin(p t + delta), y = sin(q t)) whose phase
 * turns by itself; on the right a harmonograph, the pattern two damped pendulums draw on a swinging pen.
 */
import {expr, slider, note, group} from './helpers.js';

const MAGENTA = '#b8337a';
const TEAL = '#1d8a8a';
const BLUE = '#2d70b3';
const ORANGE = '#fa7e19';
const LISSAJOUS_CENTRE_X = '-4.2';  // the two panels sit side by side on a 16 wide view
const HARMONOGRAPH_CENTRE_X = '4.2';
const PANEL_RADIUS = '3.6';  // half the height of a panel, inside the 5 above and below
const ONE_TURN = '2\\pi';
const HARMONOGRAPH_DURATION = '90';  // time units: with the damping below the pen has nearly come to rest by then
const DELTA_SPEED = 0.08;
const PSI_SPEED = 0.05;

export default {
  id: 'lissajous',
  title: 'Lissajous & harmonographs',
  blurb: 'Lissajous figures with frequency and phase sliders, and a damped-pendulum harmonograph, both animated.',
  build: () => ({
    title: 'Lissajous & harmonographs',
    settings: {grid: false, minorGrid: false, axes: false, axisNumbers: false},
    viewport: {xmin: -8, xmax: 8, ymin: -5, ymax: 5},
    items: [
      note('Left: x = sin(pt + δ), y = sin(qt). The ratio p : q sets the shape (3 : 2 is a knot with 3 lobes across and 2 down) and the phase δ turns it inside out. Right: a harmonograph, two swinging pendulums with slightly out-of-tune frequencies and friction, so the line spirals inward. Change the sliders; for a non-whole p or q the curve needs more than one turn.'),
      ...group('lissajous', 'Lissajous figure', [
        slider('p', 3, 1, 9, {step: 1}),
        slider('q', 2, 1, 9, {step: 1}),
        slider('\\delta', 0, 0, '2\\pi', {step: 0.01, playing: true, speed: DELTA_SPEED, loop: 'forward'}),
        expr(`\\left(${LISSAJOUS_CENTRE_X}+${PANEL_RADIUS}\\sin\\left(pt+\\delta\\right),${PANEL_RADIUS}\\sin\\left(qt\\right)\\right)`, MAGENTA, {lineWidth: 3.5, lineOpacity: 1, domain: {min: '0', max: ONE_TURN}}),
        expr(`\\left(${LISSAJOUS_CENTRE_X}+${PANEL_RADIUS}\\sin\\left(\\left(p+1\\right)t-\\delta\\right),${PANEL_RADIUS}\\sin\\left(\\left(q+1\\right)t\\right)\\right)`, BLUE, {lineWidth: 2, lineOpacity: 0.6, domain: {min: '0', max: ONE_TURN}}),
      ]),
      ...group('harmonograph', 'Harmonograph', [
        slider('f', 3.01, 2.5, 3.5, {step: 0.005}),
        slider('\\lambda', 0.03, 0.005, 0.1, {step: 0.001}),
        slider('\\psi', 0, 0, '2\\pi', {step: 0.01, playing: true, speed: PSI_SPEED, loop: 'forward'}),
        expr(`\\left(${HARMONOGRAPH_CENTRE_X}+\\frac{${PANEL_RADIUS}}{2}e^{-\\lambda t}\\left(\\sin\\left(2t+\\psi\\right)+\\sin\\left(3t\\right)\\right),\\frac{${PANEL_RADIUS}}{2}e^{-\\lambda t}\\left(\\sin\\left(\\frac{2f}{3}t+\\frac{\\pi}{2}\\right)+\\sin\\left(ft\\right)\\right)\\right)`, TEAL, {lineWidth: 1.5, lineOpacity: 0.9, domain: {min: '0', max: HARMONOGRAPH_DURATION}}),
        expr(`\\left(${HARMONOGRAPH_CENTRE_X}+\\frac{${PANEL_RADIUS}}{2}e^{-\\lambda t}\\left(\\sin\\left(2t+\\psi+\\frac{\\pi}{3}\\right)+\\sin\\left(3t\\right)\\right),\\frac{${PANEL_RADIUS}}{2}e^{-\\lambda t}\\left(\\sin\\left(\\frac{2f}{3}t+\\frac{\\pi}{2}\\right)+\\sin\\left(ft\\right)\\right)\\right)`, ORANGE, {lineWidth: 1.2, lineOpacity: 0.6, domain: {min: '0', max: HARMONOGRAPH_DURATION}}),
      ]),
      note('Harmonograph sliders: f detunes the pendulums (an exact whole number gives a closed loop, anything else a slowly turning rosette), λ is the friction, ψ the starting phase of one pendulum.'),
    ],
  }),
};
