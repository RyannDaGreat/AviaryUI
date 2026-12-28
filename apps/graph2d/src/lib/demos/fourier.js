/**
 * Demo "Fourier square wave": a square wave of height A built from N sine harmonics, with the spinning-circle
 * (epicycle) construction at the left that draws the same wave.
 *
 *   S(x) = (4A/pi) sum_{k=1..N} sin((2k-1)x) / (2k-1)
 *
 * Each term is a circle of radius R(k) = 4A / (pi (2k-1)) turning (2k-1) times as fast as the first; the height of the
 * chain's tip at time s equals S(s). X(m) and Y(m) are the tip of the chain of the first m circles.
 */
import {expr, slider, note, ink, group} from './helpers.js';

const RED = '#c74440';
const BLUE = '#2d70b3';
const GREEN = '#388c46';
const GREY = '#7d8494';
const PURPLE = '#6042a6';
const ORANGE = '#fa7e19';
const ORIGIN_X = '-8.2';  // graph x of the centre of the first circle, left of the wave
const WAVE_START_X = '-4.7';  // the wave is drawn from here so it never overlaps the circles (it still shows the jump at -pi)
const WAVE_END_X = '9';
const GIBBS = '1.179';  // the partial sums overshoot the jump by 9 percent of its size: the peak is about 1.179 A
const VISIBLE_CIRCLES = 6;  // circles drawn for k = 1..6 (later ones are too small to see)
const FAINT_HARMONICS = '\\left[1,3,5,7,9\\right]';

/**
 * Pure function. The circle of harmonic k, centred on the tip of the chain of the first k-1 circles; present only when
 * N >= k.
 *
 * @param {number} k
 * @returns {object[]} circle and spoke
 * @example epicycle(1).length // 2
 */
function epicycle(k) {
  const here = `\\left\\{N\\ge${k}\\right\\}`;
  return [
    ink(`\\left(${ORIGIN_X}+X\\left(${k - 1}\\right)+R\\left(${k}\\right)\\cos t,Y\\left(${k - 1}\\right)+R\\left(${k}\\right)\\sin t\\right)${here}`, BLUE, 1.5, {lineOpacity: 0.6, domain: {min: '0', max: '2\\pi'}}),
    ink(`\\left(${ORIGIN_X}+X\\left(${k - 1}\\right)+tR\\left(${k}\\right)\\cos\\left(\\left(2\\cdot${k}-1\\right)s\\right),Y\\left(${k - 1}\\right)+tR\\left(${k}\\right)\\sin\\left(\\left(2\\cdot${k}-1\\right)s\\right)\\right)${here}`, RED, 2.5, {domain: {min: '0', max: '1'}}),
  ];
}

export default {
  id: 'fourier',
  title: 'Fourier square wave',
  blurb: 'Add sine waves to build a square wave, and watch spinning circles draw it.',
  build: () => ({
    title: 'Fourier square wave',
    settings: {piTicksX: true},
    viewport: {xmin: -11.5, xmax: 8.5, ymin: -6.25, ymax: 6.25},
    items: [
      note('A square wave is a sum of odd sine waves: sin x + sin 3x / 3 + sin 5x / 5 + ... , times 4A / π. Slider N is how many terms are added (it keeps growing and shrinking by itself). Watch the corners sharpen and the overshoot at each jump (the Gibbs ringing, about 18% of A) refuse to go away.'),
      ...group('wave', 'The wave', [
        slider('N', 12, 1, 25, {step: 1, playing: true, speed: 0.12, loop: 'pingpong'}),
        slider('A', 2, 0.5, 3, {step: 0.1}),
        expr('S\\left(x\\right)=\\frac{4A}{\\pi}\\sum_{k=1}^{N}\\frac{\\sin\\left(\\left(2k-1\\right)x\\right)}{2k-1}', RED, {lineWidth: 4, lineOpacity: 1, domain: {min: WAVE_START_X, max: WAVE_END_X}}),
        expr('y=A\\operatorname{sign}\\left(\\sin x\\right)', GREY, {lineStyle: 'dashed', lineWidth: 2, domain: {min: WAVE_START_X, max: WAVE_END_X}}),
        expr(`y=\\frac{4A}{\\pi}\\frac{\\sin\\left(${FAINT_HARMONICS}x\\right)}{${FAINT_HARMONICS}}`, BLUE, {lineWidth: 1.5, lineOpacity: 0.35, domain: {min: WAVE_START_X, max: WAVE_END_X}}),
        expr(`y=${GIBBS}A`, ORANGE, {lineStyle: 'dotted', lineWidth: 2, domain: {min: WAVE_START_X, max: WAVE_END_X}}),
        expr('E=\\int_{0}^{\\pi}\\left(S\\left(x\\right)-A\\right)^2dx', PURPLE),
      ]),
      note('E is the squared error between the partial sum and the target on 0 to π. The faint blue curves are the first five harmonics on their own (k = 1 to 5, whatever N is); the orange dotted line is the Gibbs overshoot level.'),
      ...group('circles', 'Spinning circles', [
        slider('s', 0, 0, '2\\pi', {step: 0.001, playing: true, speed: 0.1, loop: 'forward'}),
        expr('R\\left(k\\right)=\\frac{4A}{\\pi\\left(2k-1\\right)}', BLUE, {hidden: true}),
        expr('X\\left(m\\right)=\\sum_{k=1}^{m}R\\left(k\\right)\\cos\\left(\\left(2k-1\\right)s\\right)', BLUE, {hidden: true}),
        expr('Y\\left(m\\right)=\\sum_{k=1}^{m}R\\left(k\\right)\\sin\\left(\\left(2k-1\\right)s\\right)', BLUE, {hidden: true}),
        ...Array.from({length: VISIBLE_CIRCLES}, (_, i) => epicycle(i + 1)).flat(),
        expr(`\\left(${ORIGIN_X}+X\\left(N\\right),Y\\left(N\\right)\\right)`, RED, {pointSize: 12, lineOpacity: 1}),
        ink(`\\left(${ORIGIN_X}+X\\left(N\\right)+t\\left(s-\\left(${ORIGIN_X}+X\\left(N\\right)\\right)\\right),Y\\left(N\\right)\\right)`, GREEN, 1.5, {lineStyle: 'dashed', domain: {min: '0', max: '1'}}),
        expr('\\left(s,S\\left(s\\right)\\right)', GREEN, {pointSize: 12, lineOpacity: 1}),
      ]),
      note('Each circle is one term: radius 4A / (π(2k-1)), spinning 2k-1 times faster than the first. The tip of the chain is at the same height as the red wave at x = s, joined by the green dashed line.'),
    ],
  }),
};
