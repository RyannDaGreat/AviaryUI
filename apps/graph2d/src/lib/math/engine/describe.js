/**
 * Plain-text display of computed values (the "= 3.14" under an expression row).
 */
import {Point, Polygon} from '../builtins.js';

const DISPLAY_DIGITS = 6;  // significant digits shown: enough to read a result, short enough to fit the row
const PREVIEW_ITEMS = 6;  // list items shown before the "… n items" tail: a row is one line, not a table
const SCIENTIFIC_ABOVE = 1e9;  // magnitudes outside [1/SCIENTIFIC_ABOVE .. SCIENTIFIC_ABOVE) print as a×10^b
const SUPERSCRIPT = {'-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹'};

/**
 * Pure function. A number as short text: 6 significant digits, trailing zeros dropped, scientific for huge or tiny.
 *
 * @param {number} value
 * @param {number} [digits]
 * @returns {string}
 * @example describeNumber(Math.PI) // '3.14159'
 * @example describeNumber(1 / 3) // '0.333333'
 * @example describeNumber(1.5e12) // '1.5×10¹²'
 * @example describeNumber(NaN) // 'undefined'
 */
export function describeNumber(value, digits = DISPLAY_DIGITS) {
  if (Number.isNaN(value)) return 'undefined';
  if (!Number.isFinite(value)) return value < 0 ? '−∞' : '∞';
  if (value === 0) return '0';
  const magnitude = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (magnitude >= SCIENTIFIC_ABOVE || magnitude < 1 / SCIENTIFIC_ABOVE) {
    const [mantissa, exponent] = magnitude.toExponential(digits - 1).split('e');
    const power = [...String(Number(exponent))].map(c => SUPERSCRIPT[c]).join('');
    return `${sign}${Number(mantissa)}×10${power}`;
  }
  return sign + String(Number(magnitude.toPrecision(digits)));
}

/**
 * Pure function. Any math value (number, point, list, polygon, boolean) as short text.
 *
 * @param {*} value
 * @returns {string}
 * @example describeValue(new Point(1, 2.5)) // '(1, 2.5)'
 * @example describeValue([1, 2, 3]) // '[1, 2, 3]'
 * @example describeValue(Array.from({length: 20}, (_, i) => i)) // '[0, 1, 2, 3, 4, 5, … 20 items]'
 * @example describeValue(true) // 'true'
 */
export function describeValue(value) {
  if (typeof value === 'number') return describeNumber(value);
  if (typeof value === 'boolean') return String(value);
  if (value instanceof Point) return `(${describeNumber(value.x)}, ${describeNumber(value.y)})`;
  if (value instanceof Polygon) return `polygon of ${value.points.length} points`;
  if (Array.isArray(value)) {
    if (value.length <= PREVIEW_ITEMS) return `[${value.map(describeValue).join(', ')}]`;
    return `[${value.slice(0, PREVIEW_ITEMS).map(describeValue).join(', ')}, … ${value.length} items]`;
  }
  return String(value);
}
