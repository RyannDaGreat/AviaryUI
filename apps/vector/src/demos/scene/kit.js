/**
 * Small drawing helpers shared by the "Illustrated scene" demo: a seeded PRNG, paths from SVG data with no stroke,
 * named groups and matrix shorthands.
 */
import {path, group, NONE} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {mul, translate, scaleAbout} from "../../doc/geom.js";

/**
 * Near-pure function (the returned generator advances its own state). mulberry32: a tiny seeded PRNG giving
 * floats in [0, 1), so the scatter of stars and snow is the same on every build.
 *
 * Examples:
 *     >>> const r = mulberry32(7); [r(), r()].every(v => v >= 0 && v < 1)
 *     true
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Near-pure function (new id). A path node from SVG path data, unstroked unless props say otherwise.
 *
 * Examples:
 *     >>> P("M0 0L10 0L5 8Z", {name: "Tri"}).subpaths[0].pts.length
 *     3
 */
export function P(d, props = {}) {
  return path(fromD(d), {stroke: NONE, ...props});
}

/**
 * Near-pure function (new id). A named group.
 *
 * Examples:
 *     >>> G("Sky", []).name
 *     "Sky"
 */
export function G(name, children, props = {}) {
  return group(children, {name, ...props});
}

/**
 * Pure function. Matrix placing local art at (x, y) scaled by s, mirrored horizontally when flip.
 *
 * Examples:
 *     >>> place(10, 20, 2)
 *     [2, 0, 0, 2, 10, 20]
 *     >>> place(0, 0, 1, true)
 *     [-1, 0, 0, 1, 0, 0]
 */
export function place(x, y, s = 1, flip = false) {
  return mul(translate(x, y), scaleAbout(flip ? -s : s, s));
}

/**
 * Pure function. "x y" pairs of a list of points joined for path data.
 *
 * Examples:
 *     >>> poly([[0, 0], [10, 0], [5, 8]])
 *     "M0 0L10 0L5 8Z"
 */
export function poly(points, closed = true) {
  return points.map(([x, y], i) => (i ? "L" : "M") + round(x) + " " + round(y)).join("") + (closed ? "Z" : "");
}

/** Pure function. Rounds to 2 decimals for compact path data. Examples: >>> round(1.23456) → 1.23 */
export const round = v => Math.round(v * 100) / 100;

/**
 * Pure function. Path data for a smooth closed or open curve through points (Catmull-Rom converted to cubics).
 *
 * Args:
 *     points ([[x, y]]): at least 2 points
 *     closed (boolean): wrap around
 *     tension (number): 1 = standard Catmull-Rom, smaller = tighter
 *
 * Examples:
 *     >>> smooth([[0, 0], [10, 10], [20, 0]], false).startsWith("M0 0C")
 *     true
 */
export function smooth(points, closed = false, tension = 1) {
  const n = points.length, at = i => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = "M" + round(points[0][0]) + " " + round(points[0][1]);
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), k = tension / 6;
    const c1 = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2 = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += "C" + [c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]].map(round).join(" ");
  }
  return d + (closed ? "Z" : "");
}

/**
 * Pure function. Path data for a circle as two arcs (handy for compound paths of many dots).
 *
 * Examples:
 *     >>> dot(10, 10, 2)
 *     "M8 10A2 2 0 1 0 12 10A2 2 0 1 0 8 10Z"
 */
export function dot(cx, cy, r) {
  const x1 = round(cx - r), x2 = round(cx + r), y = round(cy), rr = round(r);
  return `M${x1} ${y}A${rr} ${rr} 0 1 0 ${x2} ${y}A${rr} ${rr} 0 1 0 ${x1} ${y}Z`;
}
