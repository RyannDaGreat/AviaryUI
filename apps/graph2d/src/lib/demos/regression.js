/**
 * Demo "Data regression": two small made-up data sets, three fits (line, parabola, exponential), live R-squared, and
 * every point draggable so the fits move with it.
 */
import {expr, table, note, group} from './helpers.js';

const BLUE = '#2d70b3';
const ORANGE = '#fa7e19';
const RED = '#c74440';
const GREEN = '#388c46';
const STUDY_HOURS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const EXAM_SCORE = ['24', '33', '36', '49', '52', '60', '64', '66', '73', '71', '78', '77'];  // percent: climbs, then levels off
const WEEKS = STUDY_HOURS;  // same x grid for the second data set
const COLONY_SIZE = ['2.5', '4', '5', '6', '9', '10', '14', '19', '22', '30', '37', '47'];  // thousands of cells: about 2.5 e^(0.25 x)
const POINT_SIZE = 11;

export default {
  id: 'regression',
  title: 'Data regression',
  blurb: 'Fit a line, a parabola and an exponential to data, with live R², and drag the points to see the fits move.',
  build: () => ({
    title: 'Data regression',
    settings: {lockAspect: false, xLabel: 'x', yLabel: 'y'},
    viewport: {xmin: -0.5, xmax: 13.5, ymin: -8, ymax: 92},
    items: [
      note('Blue dots: hours studied (x) against exam score (y). Orange dots: weeks (x) against bacteria colony size in thousands (y). All numbers are made up. Drag any dot, or edit a cell, and every fit recomputes.'),
      ...group('study', 'Exam scores: line and parabola', [
        table([
          {latex: 'x_1', values: STUDY_HOURS},
          {latex: 'y_1', values: EXAM_SCORE, color: BLUE, drag: 'both', pointSize: POINT_SIZE},
        ]),
        expr('y_1\\sim mx_1+k', RED, {lineWidth: 3, lineOpacity: 1}),
        expr('y_1\\sim ax_1^2+bx_1+c', GREEN, {lineWidth: 3, lineOpacity: 1}),
      ]),
      note('Red: straight line y = mx + k. Green: parabola y = ax² + bx + c. The parabola has a higher R² because the scores flatten out: more hours help less and less. The R² of each fit is shown on its row.'),
      ...group('colony', 'Bacteria: exponential', [
        table([
          {latex: 'x_2', values: WEEKS},
          {latex: 'y_2', values: COLONY_SIZE, color: ORANGE, drag: 'both', pointSize: POINT_SIZE},
        ]),
        expr('y_2\\sim pe^{qx_2}', ORANGE, {lineWidth: 3, lineOpacity: 1}),
      ]),
      note('The orange curve is y = p·e^(q·x). q is the growth rate per week: with q ≈ 0.25 the colony multiplies by e^0.25 ≈ 1.28 every week, about 28% growth. An exponential is a straight line on a log scale, which is why its R² is so close to 1.'),
    ],
  }),
};
