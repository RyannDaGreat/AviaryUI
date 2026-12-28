/**
 * Pure helpers for editing paints (fill and stroke): switching type, gradient angle, and stop lists.
 * A paint is {type: "none"} | solid | linear | radial as in doc/model.js; gradient endpoints are fractions of the node's box.
 */
import {NONE, solid, linear, radial} from "../../doc/model.js";
import {shadeOf, sampleStops, withAlpha} from "../../doc/color.js";

export const PAINT_TYPES = ["none", "solid", "linear", "radial"];
const FLAT_ANGLE = 180;
const FRACTION_DECIMALS = 1e4;  // gradient fractions are stored to four decimals, as the gradient tool does
export const MIN_STOPS = 2;  // an SVG gradient needs two stops to be a gradient at all; the model, svgout and the gradient tool all assume it

/** Pure function. Rounds a fraction to four decimals. @example round(0.123456) // 0.1235 */
const round = v => Math.round(v * FRACTION_DECIMALS) / FRACTION_DECIMALS;

/**
 * Pure function. The colour and alpha a paint shows as a single swatch: a solid's colour, a gradient's first stop, else the fallback.
 *
 * Examples:
 *     >>> baseColor({type: "solid", color: "#ff0000", alpha: 0.5}, "#000000")
 *     {color: "#ff0000", alpha: 0.5}
 *     >>> baseColor({type: "none"}, "#123456")
 *     {color: "#123456", alpha: 1}
 */
export function baseColor(paint, fallback) {
  if (paint?.type === "solid") return {color: paint.color, alpha: paint.alpha ?? 1};
  if (paint?.stops) return {color: paint.stops[0].color, alpha: paint.stops[0].alpha ?? 1};
  return {color: fallback, alpha: 1};
}

/**
 * Pure function. The paint changed to another type, keeping a sensible colour: a solid becomes the first stop, a
 * gradient becomes its first stop's colour, switching between the two gradients keeps the stops.
 *
 * Args:
 *     paint (Paint): the current paint
 *     type (string): none|solid|linear|radial
 *     fallback (string): "#rrggbb" used when the current paint has no colour (none)
 *
 * Returns:
 *     Paint
 *
 * Examples:
 *     >>> convertPaint({type: "solid", color: "#ff0000", alpha: 1}, "linear", "#000000").stops[0].color
 *     "#ff0000"
 *     >>> convertPaint({type: "linear", stops: [{offset: 0, color: "#00ff00"}, {offset: 1, color: "#000000"}], x1: 0, y1: 0, x2: 1, y2: 0}, "solid", "#000000").color
 *     "#00ff00"
 *     >>> convertPaint({type: "none"}, "radial", "#336699").type
 *     "radial"
 */
export function convertPaint(paint, type, fallback) {
  if (paint?.type === type) return paint;
  if (type === "none") return NONE;
  const {color, alpha} = baseColor(paint, fallback);
  if (type === "solid") return solid(color, alpha);
  const fresh = (type === "linear" ? linear : radial)([color, shadeOf(color)]);
  if (!paint?.stops) return {...fresh, stops: fresh.stops.map((s, i) => (i === 0 ? {...s, alpha} : s))};
  return {...fresh, stops: paint.stops.map(s => ({...s}))};
}

/**
 * Pure function. The angle (degrees, 0 = left to right, 90 = top to bottom, in the box's fraction space) of a linear gradient.
 *
 * Examples:
 *     >>> linearAngle({x1: 0.5, y1: 0, x2: 0.5, y2: 1})
 *     90
 *     >>> linearAngle({x1: 0, y1: 0.5, x2: 1, y2: 0.5})
 *     0
 */
export function linearAngle(paint) {
  return Math.atan2(paint.y2 - paint.y1, paint.x2 - paint.x1) * FLAT_ANGLE / Math.PI;
}

/**
 * Pure function. A linear gradient turned to `deg` about its own centre, keeping its length.
 *
 * Examples:
 *     >>> withLinearAngle({type: "linear", stops: [], x1: 0, y1: 0.5, x2: 1, y2: 0.5}, 90)
 *     {type: "linear", stops: [], x1: 0.5, y1: 0, x2: 0.5, y2: 1}
 */
export function withLinearAngle(paint, deg) {
  const cx = (paint.x1 + paint.x2) / 2, cy = (paint.y1 + paint.y2) / 2;
  const half = Math.hypot(paint.x2 - paint.x1, paint.y2 - paint.y1) / 2;
  const a = deg * Math.PI / FLAT_ANGLE, dx = Math.cos(a) * half, dy = Math.sin(a) * half;
  return {...paint, x1: round(cx - dx), y1: round(cy - dy), x2: round(cx + dx), y2: round(cy + dy)};
}

/**
 * Pure function. Stops sorted by offset. `tag` (an index into the input) is followed: the result says where that stop landed.
 * Equal offsets keep their order, except the tagged stop goes last among them (it is the one being dragged onto the others).
 *
 * Returns:
 *     {stops: Stop[], index: number}
 *
 * Examples:
 *     >>> sortStops([{offset: 0.8, color: "#a"}, {offset: 0.2, color: "#b"}], 0)
 *     {stops: [{offset: 0.2, color: "#b"}, {offset: 0.8, color: "#a"}], index: 1}
 */
export function sortStops(stops, tag = 0) {
  const order = stops.map((s, i) => ({s, i, last: i === tag ? 1 : 0})).sort((a, b) => a.s.offset - b.s.offset || a.last - b.last);
  return {stops: order.map(e => e.s), index: order.findIndex(e => e.i === tag)};
}

/**
 * Pure function. The stops mirrored: offset becomes 1 - offset, order flips.
 *
 * Examples:
 *     >>> reverseStops([{offset: 0, color: "#a"}, {offset: 0.25, color: "#b"}]).map(s => s.offset)
 *     [0.75, 1]
 */
export function reverseStops(stops) {
  return stops.map(s => ({...s, offset: round(1 - s.offset)})).reverse();
}

/**
 * Pure function. A new stop at `offset` with the colour the gradient has there.
 *
 * Returns:
 *     {stops: Stop[], index: number}  the new list and the new stop's place in it
 *
 * Examples:
 *     >>> addStop([{offset: 0, color: "#000000", alpha: 1}, {offset: 1, color: "#ffffff", alpha: 1}], 0.5).stops[1].color
 *     "#808080"
 */
export function addStop(stops, offset) {
  const {color, alpha} = sampleStops(stops, offset);
  return sortStops([...stops, {offset: round(offset), color, alpha}], stops.length);
}

/**
 * Pure function. The CSS background for a stop list along a bar from left to right.
 *
 * Examples:
 *     >>> gradientCss([{offset: 0, color: "#000000", alpha: 1}, {offset: 1, color: "#ffffff", alpha: 0.5}])
 *     "linear-gradient(to right, #000000ff 0%, #ffffff80 100%)"
 */
export function gradientCss(stops) {
  const PERCENT = 100;
  return `linear-gradient(to right, ${stops.map(s => `${withAlpha(s.color, s.alpha ?? 1)} ${round(s.offset * PERCENT)}%`).join(", ")})`;
}
