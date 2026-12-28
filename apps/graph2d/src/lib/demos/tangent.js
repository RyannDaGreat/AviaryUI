/**
 * Demo "Tangent explorer": the tangent and a shrinking secant line on a curve, the derivative curve underneath, and the
 * area under the curve as a definite integral.
 */
import {expr, slider, note, dot, ink, group, only} from './helpers.js';

const BLUE = '#2d70b3';
const RED = '#c74440';
const ORANGE = '#fa7e19';
const PURPLE = '#6042a6';
const GREEN = '#388c46';
const GREY = '#7d8494';
const SECANT_SHRINK_SPEED = 0.25;  // slider speed of h: slow enough to watch the secant turn into the tangent
const MIN_H = '0.01';  // h = 0 would make the secant slope 0/0

export default {
  id: 'tangent',
  title: 'Tangent explorer',
  blurb: 'Slide a point along a curve: tangent, shrinking secant, derivative curve and area under it.',
  build: () => ({
    title: 'Tangent explorer',
    settings: {},
    viewport: {xmin: -7.2, xmax: 7.2, ymin: -4.5, ymax: 4.5},
    items: [
      note('Drag a along the curve. The red line is the tangent at x = a, with slope f\'(a). The orange line is the secant through (a, f(a)) and (a+h, f(a+h)); h shrinks by itself, and as it does the secant slope m_s closes in on f\'(a).'),
      ...group('curve', 'The curve and its derivative', [
        expr('f\\left(x\\right)=\\frac{x^3}{10}-0.5x+1.4\\sin\\left(1.2x\\right)', BLUE, {lineWidth: 4, lineOpacity: 1}),
        expr('y=f\'\\left(x\\right)', PURPLE, {lineStyle: 'dashed', lineWidth: 2.5, lineOpacity: 0.8}),
      ]),
      note('Blue: f(x). Purple dashed: its derivative f\'(x), the slope of the blue curve everywhere.'),
      ...group('tangent', 'Tangent and secant', [
        slider('a', -0.6, -5, 5, {step: 0.01}),
        slider('h', 2.5, MIN_H, 3, {step: 0.01, playing: true, speed: SECANT_SHRINK_SPEED, loop: 'pingpong'}),
        expr('m=f\'\\left(a\\right)', RED),
        expr('m_s=\\frac{f\\left(a+h\\right)-f\\left(a\\right)}{h}', ORANGE),
        expr('\\Delta=m_s-m', GREY),
        expr('y=m_s\\left(x-a\\right)+f\\left(a\\right)', ORANGE, {lineWidth: 2.5, lineOpacity: 0.9}),
        expr('y=m\\left(x-a\\right)+f\\left(a\\right)', RED, {lineWidth: 3, lineOpacity: 1}),
        expr('\\left(a+h,f\\left(a+h\\right)\\right)', ORANGE, {pointSize: 11, lineOpacity: 1}),
        dot('\\left(a,f\\left(a\\right)\\right)', RED, '', {pointSize: 14, lineOpacity: 1}),
        ink('\\left(a,f\\left(a\\right)+t\\left(m-f\\left(a\\right)\\right)\\right)', GREY, 1.5, {lineStyle: 'dotted', domain: {min: '0', max: '1'}}),
        expr('\\left(a,m\\right)', PURPLE, {pointSize: 12, pointStyle: 'open'}),
      ]),
      note('m is the slope of the tangent, m_s the slope of the secant, Δ their difference. The purple hollow point (a, m) sits on the derivative curve: its height IS the tangent slope.'),
      ...group('area', 'Area under the curve', [
        slider('w', 2, 0, 6, {step: 0.01}),
        expr(`0\\le y\\le f\\left(x\\right)${only('a\\le x\\le a+w')}`, GREEN, {fillOpacity: 0.3, lineWidth: 0}),
        expr(`f\\left(x\\right)\\le y\\le0${only('a\\le x\\le a+w')}`, RED, {fillOpacity: 0.3, lineWidth: 0}),
        expr('I=\\int_{a}^{a+w}f\\left(x\\right)dx', GREEN),
      ]),
      note('I is the definite integral of f from a to a+w: area above the axis counts positive (green), area below counts negative (red). Change w for the width of the strip.'),
    ],
  }),
};
