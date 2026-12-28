/**
 * Demo "Polar garden": two roses turning in opposite directions, a limacon, a cardioid and a spiral, all polar curves
 * r = f(theta) around the origin, each with its own sliders.
 *
 * The roses' filled petals are the region r <= a P(n, angle - phi), written with the two-argument arctan (the angle of the
 * point (x, y)) because the engine has no polar inequalities. P(n, u) = cos(n u), or |cos(n u)| when n is even: a rose
 * with an even n has 2n petals, the negative half of the cosine making the other n.
 */
import {expr, slider, note, group} from './helpers.js';

const MAGENTA = '#b8337a';
const GREEN = '#388c46';
const BLUE = '#2d70b3';
const ORANGE = '#fa7e19';
const TEAL = '#1d8a8a';
const ONE_TURN = '2\\pi';
const SPIRAL_TURNS = '6\\pi';
const ROSE_TURN_SPEED = 0.1;  // slider speed of the turning roses
const PETAL_FILL = 0.2;
const OUTLINE = 3;
const INNER_ROSE_SIZE = '0.55';  // the second rose is this fraction of the first
const INNER_ROSE_EXTRA_PETALS = 2;  // and has this many more petals: the two interlock

/**
 * Pure function. The row text of the region inside a rose r = size * cos(n (theta - turn)).
 *
 * @param {string} size - LaTeX
 * @param {string} petals - LaTeX count n
 * @param {string} turn - LaTeX angle subtracted from theta
 * @returns {string}
 * @example roseFill('a', 'k', '\\varphi') // '\\sqrt{x^2+y^2}\\le aP\\left(k,\\arctan\\left(y,x\\right)-\\left(\\varphi\\right)\\right)'
 */
const roseFill = (size, petals, turn) => `\\sqrt{x^2+y^2}\\le ${size}P\\left(${petals},\\arctan\\left(y,x\\right)-\\left(${turn}\\right)\\right)`;

export default {
  id: 'polar',
  title: 'Polar garden',
  blurb: 'Interlocking roses, a limaçon, a cardioid and a spiral, each with sliders; the roses turn by themselves.',
  build: () => ({
    title: 'Polar garden',
    settings: {},
    viewport: {xmin: -8, xmax: 8, ymin: -5, ymax: 5},
    items: [
      note('Every curve is r = f(θ): the distance from the centre as a function of the angle. k is the number of petals of the big rose (an even k gives 2k petals), a its size; the small rose has two more petals and turns the other way, so they never stop interlocking.'),
      ...group('roses', 'Two roses r = a cos kθ', [
        slider('k', 5, 1, 12, {step: 1}),
        slider('a', 4.4, 0.5, 5, {step: 0.1}),
        slider('\\varphi', 0, 0, '2\\pi', {step: 0.01, playing: true, speed: ROSE_TURN_SPEED, loop: 'forward'}),
        expr('P\\left(n,u\\right)=\\left\\{\\operatorname{mod}\\left(n,2\\right)=1:\\cos\\left(nu\\right),\\left|\\cos\\left(nu\\right)\\right|\\right\\}', MAGENTA, {hidden: true}),
        expr(roseFill('a', 'k', '\\varphi'), MAGENTA, {fillOpacity: PETAL_FILL, lineWidth: 0}),
        expr('r=a\\cos\\left(k\\left(\\theta-\\varphi\\right)\\right)', MAGENTA, {lineWidth: OUTLINE, lineOpacity: 1, domain: {min: '0', max: ONE_TURN}}),
        expr(roseFill(`${INNER_ROSE_SIZE}a`, `k+${INNER_ROSE_EXTRA_PETALS}`, '-\\varphi'), BLUE, {fillOpacity: PETAL_FILL, lineWidth: 0}),
        expr(`r=${INNER_ROSE_SIZE}a\\cos\\left(\\left(k+${INNER_ROSE_EXTRA_PETALS}\\right)\\left(\\theta+\\varphi\\right)\\right)`, BLUE, {lineWidth: OUTLINE, lineOpacity: 1, domain: {min: '0', max: ONE_TURN}}),
      ]),
      ...group('limacon', 'Limaçon r = b + d cos θ', [
        slider('b', 1.1, 0, 3, {step: 0.05}),
        slider('d', 2.2, 0, 4, {step: 0.05}),
        expr('r=b+d\\cos\\theta', GREEN, {lineWidth: OUTLINE, lineOpacity: 1, domain: {min: '0', max: ONE_TURN}}),
      ]),
      ...group('cardioid', 'Cardioid r = c (1 - sin θ)', [
        slider('c', 1, 0.2, 2, {step: 0.05}),
        expr('\\sqrt{x^2+y^2}\\le c\\left(1-\\sin\\left(\\arctan\\left(y,x\\right)\\right)\\right)', ORANGE, {fillOpacity: PETAL_FILL, lineWidth: 0}),
        expr('r=c\\left(1-\\sin\\theta\\right)', ORANGE, {lineWidth: OUTLINE, lineOpacity: 1, domain: {min: '0', max: ONE_TURN}}),
      ]),
      ...group('spiral', 'Archimedean spiral r = sθ', [
        slider('s', 0.25, 0.05, 0.5, {step: 0.01}),
        expr('r=s\\theta', TEAL, {lineWidth: 2, lineOpacity: 0.7, domain: {min: '0', max: SPIRAL_TURNS}}),
      ]),
      note('Green: limaçon (it has an inner loop when d is bigger than b). Orange: cardioid, the heart-shaped special case b = d. Teal: Archimedean spiral, whose arms are evenly spaced by 2πs.'),
    ],
  }),
};
