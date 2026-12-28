/**
 * Slider helpers: reading bounds, stepping an animated slider, writing a slider row's LaTeX.
 */
import {parseLatex, ParseError} from '../math/parse.js';
import {evaluate} from '../math/evaluate.js';
import {symbolLatex, formatNumber} from '../math/latex.js';

export const SLIDER_SECONDS = 8;  // seconds one pass over the range takes at speed 1: slow enough to watch a curve change, fast enough not to bore
const VALUE_DIGITS = 12;  // digits written into a slider's LaTeX: enough that the animation never shows rounding, short enough to read
const SLIDER_STEPS = 200;  // an automatic step splits the range into this many steps (the range input's grid; animation is continuous)

/**
 * Pure function. The number in a bound field's LaTeX (2\pi works), or `fallback` when it is blank or not a number.
 * Half-typed input is expected while the user types, so a parse failure is not an error here.
 *
 * @param {string} text
 * @param {number} fallback
 * @returns {number}
 * @example parseBound('10', 0) // 10
 * @example parseBound('2\\pi', 0) // 6.283185307179586
 * @example parseBound('', -10) // -10
 */
export function parseBound(text, fallback) {
  if (!text?.trim()) return fallback;
  try {
    const value = evaluate(parseLatex(text));
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  } catch (error) {
    if (error instanceof ParseError) return fallback;
    throw error;
  }
}

/**
 * Pure function. A bound's LaTeX as the plain field shows it: `\pi` as the letter π.
 *
 * @param {string} latex
 * @returns {string}
 * @example boundText('2\\pi') // '2π'
 * @example boundText('-10') // '-10'
 */
export const boundText = latex => latex.replaceAll('\\pi', 'π');

/**
 * Pure function. The LaTeX stored for what was typed in a bound field: the letter π back to `\pi`.
 *
 * @param {string} text
 * @returns {string}
 * @example boundLatex('2π') // '2\\pi'
 * @example boundLatex('5') // '5'
 */
export const boundLatex = text => text.replaceAll('π', '\\pi');

/**
 * Pure function. The LaTeX of a slider row: `name=value`.
 *
 * @param {string} name - e.g. 'a' or 'theta' or 'a_1'
 * @param {number} value
 * @returns {string}
 * @example sliderLatex('a', 1.5) // 'a=1.5'
 * @example sliderLatex('theta', 2) // '\\theta=2'
 */
export function sliderLatex(name, value) {
  return `${symbolLatex(name)}=${formatNumber(value, VALUE_DIGITS)}`;
}

/**
 * Pure function. The LaTeX of a point row from two numbers.
 *
 * @param {number} x
 * @param {number} y
 * @returns {string}
 * @example pointLatex(1, -2.5) // '(1,-2.5)'
 */
export function pointLatex(x, y) {
  return `(${formatNumber(x, VALUE_DIGITS)},${formatNumber(y, VALUE_DIGITS)})`;
}

/**
 * Pure function. The step of the slider's range input: the item's own step, or a 1/200 of the range.
 *
 * @param {number} min
 * @param {number} max
 * @param {string} stepText
 * @returns {number}
 * @example sliderStep(0, 10, '') // 0.05
 * @example sliderStep(0, 10, '1') // 1
 */
export function sliderStep(min, max, stepText) {
  const own = parseBound(stepText, 0);
  return own > 0 ? own : (max - min) / SLIDER_STEPS || 1;
}

/**
 * Pure function. Moves an animated slider forward by `dt` seconds.
 *
 * @param {{value: number, min: number, max: number, step: number, direction: 1|-1, speed: number, loop: 'pingpong'|'forward'|'once'}} state
 * @param {number} dt - seconds since the last frame
 * @returns {{value: number, direction: 1|-1, finished: boolean}}
 * @example stepSlider({value: 0, min: 0, max: 8, step: 0, direction: 1, speed: 1, loop: 'forward'}, 1).value // 1
 * @example stepSlider({value: 7.5, min: 0, max: 8, step: 0, direction: 1, speed: 1, loop: 'pingpong'}, 1) // {value: 7.5, direction: -1, finished: false}
 * @example stepSlider({value: 7.5, min: 0, max: 8, step: 0, direction: 1, speed: 1, loop: 'once'}, 1) // {value: 8, direction: 1, finished: true}
 */
export function stepSlider({value, min, max, step, direction, speed, loop}, dt) {
  const range = max - min;
  const travel = (range / SLIDER_SECONDS) * speed * dt * direction;
  let next = value + travel, dir = direction, finished = false;
  if (next > max || next < min) {
    const over = next > max ? next - max : min - next;
    if (loop === 'forward') next = next > max ? min + (over % range) : max - (over % range);
    else if (loop === 'pingpong') { dir = -direction; next = next > max ? max - (over % range) : min + (over % range); }
    else { next = next > max ? max : min; finished = true; }
  }
  if (step > 0) next = min + Math.round((next - min) / step) * step;
  return {value: Number(next.toPrecision(VALUE_DIGITS)), direction: dir, finished};
}
