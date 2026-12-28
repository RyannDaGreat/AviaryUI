/**
 * The Nightjar Observatory logo concepts. Every mark is a named group drawn in its own frame centred on (0, 0) and
 * about 200 units across; `placed` moves and scales it onto the sheet with the group's matrix.
 */
import {rect, ellipse, circle, polygon, star, path, text, group, solid, linear, radial, NONE} from "../../doc/model.js";
import {fromD} from "../../doc/pathdata.js";
import {rotateAbout, mul, translate} from "../../doc/geom.js";
import {PALETTE as P, TYPE} from "./brand.js";

const SPARKLE_POINTS = 4;
const SPARKLE_INNER = 0.28;     // inner radius of a four-point sparkle, as a fraction of its radius
const STAR_INNER = 0.45;        // inner radius of a five-point star
const HEX_RADIUS = 30;          // circumradius of one mirror segment
const HEX_GAP = 5;              // gap between mirror segments
const SEAL_TEXT_SIZE = 15;
const SEAL_CAP_HEIGHT = 0.7;    // Space Grotesk cap height in em: the bottom guide sits one cap height further out

/** The nightjar in flight, seen from below: long swept wings, notched tail. Frame ±100 wide, centred on its body. */
export const BIRD_D = "M0 -24 C5 -24 9 -19 10 -12 C28 -22 58 -30 100 -14 C74 -10 50 -2 24 8 C20 20 17 34 18 52 "
  + "L0 41 L-18 52 C-17 34 -20 20 -24 8 C-50 -2 -74 -10 -100 -14 C-58 -30 -28 -22 -10 -12 C-9 -19 -5 -24 0 -24 Z";

/** Pure function. A fill-only style. Examples: >>> fillOnly("#fff").stroke → {type: "none"} */
export const fillOnly = (color, alpha = 1) => ({fill: solid(color, alpha), stroke: NONE});

/** Pure function. A stroke-only style. Examples: >>> strokeOnly("#000", 2).fill → {type: "none"} */
export const strokeOnly = (color, width, extra = {}) => ({fill: NONE, stroke: solid(color), strokeWidth: width, ...extra});

/**
 * Pure function. A copy of a node moved to (cx, cy) and scaled by s (its frame origin lands on (cx, cy)).
 *
 * Examples:
 *     >>> placed({type: "group"}, 100, 50, 2).m
 *     [2, 0, 0, 2, 100, 50]
 */
export function placed(n, cx, cy, s = 1) {
  return {...n, m: [s, 0, 0, s, cx, cy]};
}

/**
 * Pure function. SVG path data for a crescent: a disc of radius r with a same-size disc, shifted right by `bite`,
 * taken out of it. The horns point right; rotate the node to aim them.
 *
 * Examples:
 *     >>> crescentD(10, 10).startsWith("M5 -8.66")
 *     true
 */
export function crescentD(r, bite) {
  const hx = bite / 2, hy = Math.sqrt(r * r - hx * hx);
  /** Pure function. Rounds to 2 decimals. @example f(1.2345) // 1.23 */
  const f = v => Math.round(v * 100) / 100;
  return `M${f(hx)} ${f(-hy)} A${r} ${r} 0 1 0 ${f(hx)} ${f(hy)} A${r} ${r} 0 0 1 ${f(hx)} ${f(-hy)} Z`;
}

/**
 * Pure function. A half-circle guide for text on a path, running left to right over the top (glyphs stand outward)
 * or under the bottom (glyphs hang inward).
 *
 * Args:
 *     r (number): radius of the baseline
 *     side ("top"|"bottom")
 *
 * Returns:
 *     Subpath[]
 *
 * Examples:
 *     >>> arcGuide(50, "top")[0].pts[0].x
 *     -50
 */
export function arcGuide(r, side) {
  return fromD(`M${-r} 0 A${r} ${r} 0 0 ${side === "top" ? 1 : 0} ${r} 0`);
}

/**
 * Pure function. A point on an ellipse of radii (rx, ry) rotated by `deg`, at parameter angle t (degrees).
 *
 * Examples:
 *     >>> ellipsePoint(10, 5, 0, 90)
 *     {x: 0, y: 5}
 */
export function ellipsePoint(rx, ry, deg, t) {
  const a = deg * Math.PI / 180, u = t * Math.PI / 180;
  const x = rx * Math.cos(u), y = ry * Math.sin(u);
  /** Pure function. Rounds to 3 decimals. @example round(1.23456) // 1.235 */
  const round = v => Math.round(v * 1000) / 1000;
  return {x: round(x * Math.cos(a) - y * Math.sin(a)), y: round(x * Math.sin(a) + y * Math.cos(a))};
}

/**
 * Pure function. Centres of a hexagonal cluster: the middle cell and the six around it (pointy-top cells).
 *
 * Examples:
 *     >>> hexCluster(10).length
 *     7
 *     >>> hexCluster(10)[1]
 *     {x: 10, y: 0}
 */
export function hexCluster(step) {
  const ring = [0, 60, 120, 180, 240, 300].map(d => ellipsePoint(step, step, d, 0));
  return [{x: 0, y: 0}, ...ring];
}

/** Near-pure function (new ids). A four-point sparkle. Examples: >>> sparkle(0, 0, 6, "#fff").points → 4 */
export const sparkle = (cx, cy, r, color) => star(cx, cy, r, SPARKLE_POINTS, SPARKLE_INNER, {...fillOnly(color), name: "Sparkle"});

/**
 * Near-pure function (new ids). The bird, scaled by s about its body and rotated by deg, at (cx, cy).
 *
 * Examples:
 *     >>> bird(0, 0, 0.5, 0, {}).type
 *     "path"
 */
export function bird(cx, cy, s, deg, style) {
  return path(fromD(BIRD_D), {name: "Nightjar", ...style, join: "round", m: mul(translate(cx, cy), mul(rotateAbout(deg), [s, 0, 0, s, 0, 0]))});
}

/**
 * Near-pure function (new ids). 01 · Nightjar & Moon, the chosen mark: the dusk bird crossing a crescent moon on a
 * night disc.
 *
 * Args:
 *     opts ({ring?: boolean}): ring adds a thin moonlight ring for use on dark grounds
 *
 * Examples:
 *     >>> markNightjar().name
 *     "Nightjar & Moon"
 */
export function markNightjar({ring = false} = {}) {
  const art = group([
    circle(0, 0, 100, {name: "Disc mask", ...fillOnly(P.midnight)}),
    circle(0, 0, 100, {name: "Night disc", fill: linear([[0, P.indigo], [0.75, P.midnight]], 115), stroke: NONE}),
    circle(-34, 70, 96, {name: "Dusk glow", fill: radial([[0, P.dusk, 0.5], [1, P.dusk, 0]]), stroke: NONE}),
    path(fromD(crescentD(46, 34)), {name: "Crescent", fill: linear([P.moonlight, "#f7dca0"], 300), stroke: NONE, m: mul(translate(26, -22), rotateAbout(-38))}),
    sparkle(-52, -40, 9, P.mist), sparkle(-30, -64, 5, P.moonlight), sparkle(62, 40, 6, P.mist),
    bird(-6, 22, 0.66, -10, {fill: solid(P.mist), stroke: solid(P.midnight), strokeWidth: 5}),
  ], {name: "Disc art", clip: true});
  return group([
    art,
    ...(ring ? [circle(0, 0, 100, {name: "Ring", ...strokeOnly(P.moonlight, 3)})] : []),
  ], {name: "Nightjar & Moon"});
}

/**
 * Near-pure function (new ids). 02 · Aperture: the dome with its shutter open; the slit is an even-odd hole that
 * lets the dusk glow through.
 *
 * Examples:
 *     >>> markAperture().children.length > 2
 *     true
 */
export function markAperture() {
  const dome = "M-72 16 A72 72 0 0 1 72 16 L84 16 L84 40 L-84 40 L-84 16 Z";
  const slit = "M-12 8 L-12 -40 A12 12 0 0 1 12 -40 L12 8 Z";
  return group([
    circle(0, -6, 92, {name: "Dusk sun", fill: linear([[0, P.moonlight], [0.55, P.dusk], [1, "#b24f3a"]], 90), stroke: NONE}),
    path(fromD(dome + " " + slit), {name: "Dome (slit is a hole)", fillRule: "evenodd", fill: linear([P.indigo, P.midnight], 90), stroke: NONE}),
    sparkle(0, -30, 7, P.mist),
    rect(-100, 52, 200, 6, {name: "Horizon", r: 3, ...fillOnly(P.midnight)}),
    rect(-64, 66, 128, 4, {name: "Horizon echo", r: 2, ...fillOnly(P.dusk)}),
  ], {name: "Aperture"});
}

/**
 * Near-pure function (new ids). 03 · Orbits: a lit planet inside dotted orbital paths, two moons riding them.
 *
 * Examples:
 *     >>> markOrbits().name
 *     "Orbits"
 */
export function markOrbits() {
  const TILT = -18, RING_RX = 72, RING_RY = 17, ORBIT_R = 94;
  const ringStyle = {...strokeOnly(P.moonlight, 5, {cap: "round"}), stroke: linear([P.dusk, P.moonlight, P.dusk], 0), m: rotateAbout(TILT)};
  const moon = ellipsePoint(ORBIT_R, ORBIT_R, 0, 205), moonB = ellipsePoint(ORBIT_R * 0.78, ORBIT_R * 0.78, 0, 28);
  return group([
    circle(0, 0, ORBIT_R, {name: "Outer orbit", ...strokeOnly(P.mist, 2.5, {dash: [0.5, 8], cap: "round", opacity: 0.8})}),
    circle(0, 0, ORBIT_R * 0.78, {name: "Inner orbit", ...strokeOnly(P.mist, 1, {opacity: 0.25})}),
    ellipse(0, 0, RING_RX, RING_RY, {name: "Ring (back)", ...ringStyle, opacity: 0.55}),
    circle(0, 0, 38, {name: "Planet", fill: radial([P.moonlight, P.dusk, "#9c3f2e"], 0.34, 0.3, 0.8), stroke: NONE}),
    path(fromD(`M${-RING_RX} 0 A${RING_RX} ${RING_RY} 0 0 0 ${RING_RX} 0`), {name: "Ring (front)", ...ringStyle}),
    circle(moon.x, moon.y, 8, {name: "Moon", ...fillOnly(P.mist)}),
    circle(moonB.x, moonB.y, 4.5, {name: "Moon", ...fillOnly(P.lichen)}),
  ], {name: "Orbits"});
}

/**
 * Near-pure function (new ids). 04 · Seal: a round badge with the name running around it (text on a path).
 *
 * Examples:
 *     >>> markSeal().children.some(c => c.onPath)
 *     true
 */
export function markSeal({ground = P.midnight, ink = P.moonlight} = {}) {
  const SEPARATOR = ellipsePoint(85, 85, 0, 12);  // just below the horizontal, centred in the gap between the two lines
  const TOP_R = 80, BOTTOM_R = TOP_R + SEAL_TEXT_SIZE * SEAL_CAP_HEIGHT;
  /** Near-pure function (new node id). Text of the seal set along a circle of radius r on the "top" or "bottom" side, centred on the arc. */
  const ringText = (content, r, side) => text(0, 0, content, {name: "Ring text · " + side, font: TYPE.label, size: SEAL_TEXT_SIZE, weight: 500, spacing: 100, align: "middle", fill: solid(ink), onPath: {subpaths: arcGuide(r, side), offset: 50}});
  return group([
    circle(0, 0, 100, {name: "Seal ground", ...fillOnly(ground)}),
    circle(0, 0, 95, {name: "Outer rule", ...strokeOnly(ink, 1)}),
    circle(0, 0, 68, {name: "Inner rule", ...strokeOnly(ink, 1.5)}),
    ringText("NIGHTJAR OBSERVATORY", TOP_R, "top"),
    ringText("DARK SKY PARK", BOTTOM_R, "bottom"),
    ...[-1, 1].map(side => star(side * SEPARATOR.x, SEPARATOR.y, 5, 5, STAR_INNER, {name: "Separator", ...fillOnly(P.dusk)})),
    path(fromD(crescentD(30, 22)), {name: "Crescent", ...fillOnly(ink), m: mul(translate(14, -16), rotateAbout(-38))}),
    bird(-2, 10, 0.44, -10, {fill: solid(ink), stroke: solid(ground), strokeWidth: 6}),
    text(0, 52, "EST. 1931", {name: "Est.", font: TYPE.data, size: 8, spacing: 200, align: "middle", fill: solid(ink, 0.8)}),
  ], {name: "Seal"});
}

/**
 * Near-pure function (new ids). 05 · Constellation: the letter N charted as stars joined by thin lines.
 *
 * Examples:
 *     >>> markConstellation().name
 *     "Constellation N"
 */
export function markConstellation() {
  const N = [[-50, 56], [-50, -6], [-46, -58], [-12, -10], [18, 22], [48, 58], [50, 4], [46, -54]];
  const MAJOR = new Set([0, 2, 5, 7]);
  const d = "M" + N.map(([x, y]) => x + " " + y).join(" L");
  const FIELD = [[-86, -30, 1.6], [-70, 70, 1.2], [80, -80, 1.4], [86, 26, 1.8], [10, -84, 1.2], [-20, 82, 1.5], [72, 84, 1.1], [-88, -86, 1.3]];
  return group([
    circle(0, 0, 98, {name: "Chart ring", ...strokeOnly(P.mist, 1, {dash: [2, 6], cap: "round", opacity: 0.4})}),
    ...FIELD.map(([x, y, r]) => circle(x, y, r, {name: "Field star", ...fillOnly(P.mist, 0.55)})),
    path(fromD(d), {name: "Chart lines", ...strokeOnly(P.mist, 1.5, {join: "round", cap: "round", opacity: 0.7})}),
    ...N.map(([x, y], i) => MAJOR.has(i)
      ? star(x, y, 11, 5, STAR_INNER, {name: "Major star", ...fillOnly(P.moonlight)})
      : circle(x, y, 4, {name: "Minor star", fill: solid(P.midnight), stroke: solid(P.mist), strokeWidth: 2})),
  ], {name: "Constellation N"});
}

/**
 * Near-pure function (new ids). 06 · Night Window: the name as a window onto the evening sky (a clipping group whose
 * first child, the text, masks the sky).
 *
 * Examples:
 *     >>> markWindow().children[0].clip
 *     true
 */
export function markWindow() {
  const WORD_SIZE = 96, WORD_BASE = 30;
  const word = text(0, WORD_BASE, "NIGHTJAR", {name: "Mask · NIGHTJAR", font: TYPE.poster, size: WORD_SIZE, spacing: 30, align: "middle", fill: solid(P.midnight)});
  const sky = group([
    word,
    rect(-160, -50, 320, 90, {name: "Evening sky", fill: linear([[0, P.midnight], [0.45, P.indigo], [0.8, P.dusk], [1, P.moonlight]], 90), stroke: NONE}),
    circle(-46, 26, 40, {name: "Setting moon", fill: radial([[0, "#fff1cf"], [0.5, P.moonlight, 0.9], [1, P.moonlight, 0]]), stroke: NONE}),
    sparkle(-70, -20, 6, P.mist), sparkle(-28, -8, 4, P.mist), sparkle(98, -28, 5, P.mist),
    path(fromD("M-160 40 C-100 14 -60 18 -20 26 C30 36 80 14 160 22 L160 40 Z"), {name: "Ridge", ...fillOnly(P.midnight)}),
  ], {name: "Sky through letters", clip: true});
  return group([
    sky,
    text(0, WORD_BASE + 30, "OBSERVATORY", {name: "Descriptor", font: TYPE.text, size: 13, weight: 500, spacing: 600, align: "middle", fill: solid(P.midnight)}),
  ], {name: "Night Window"});
}

/**
 * Near-pure function (new ids). 07 · Mirror: the telescope's segmented primary mirror with its secondary and vanes.
 *
 * Examples:
 *     >>> markMirror().name
 *     "Mirror"
 */
export function markMirror() {
  const step = Math.sqrt(3) * HEX_RADIUS + HEX_GAP;
  /** Near-pure function (new node id). One hexagonal mirror segment at {x, y}; segment i is numbered i + 1 and the first is the indigo one. */
  const segment = ({x, y}, i) => polygon(x, y, HEX_RADIUS, 6, {name: "Segment " + (i + 1), fill: linear(i === 0 ? [P.indigo, P.midnight] : [P.moonlight, P.dusk], 60 * i + 30), stroke: NONE});
  return group([
    circle(0, 0, 98, {name: "Tube", ...strokeOnly(P.midnight, 2, {dash: [14, 6]})}),
    ...hexCluster(step).map(segment),
    ...[60, 180, 300].map(deg => path(fromD("M0 0 L0 -90"), {name: "Vane", ...strokeOnly(P.midnight, 2.5, {cap: "round"}), m: rotateAbout(deg)})),  // through the gaps between segments
    circle(0, 0, 13, {name: "Secondary", fill: solid(P.mist), stroke: solid(P.midnight), strokeWidth: 3}),
  ], {name: "Mirror"});
}

/**
 * Near-pure function (new ids). 08 · Ridge: the hill and its dome at dusk, seen through a round lens (clip group).
 *
 * Examples:
 *     >>> markRidge().children[0].clip
 *     true
 */
export function markRidge() {
  const scene = group([
    circle(0, 0, 100, {name: "Lens", ...fillOnly(P.midnight)}),
    rect(-100, -100, 200, 200, {name: "Sky", fill: linear([[0, P.midnight], [0.42, P.indigo], [0.72, P.dusk], [0.86, P.moonlight]], 90), stroke: NONE}),
    circle(-28, 46, 30, {name: "Setting sun", fill: radial([[0, "#fff1cf"], [0.6, P.moonlight], [1, P.moonlight, 0]]), stroke: NONE}),
    path(fromD("M-100 58 C-60 30 -30 36 0 48 C30 60 60 34 100 40 L100 100 L-100 100 Z"), {name: "Far hills", ...fillOnly(P.lichen)}),
    path(fromD("M-100 78 C-40 70 0 34 34 30 C60 28 80 50 100 64 L100 100 L-100 100 Z M28 30 L28 20 A10 10 0 0 1 48 20 L48 31 Z"), {name: "Hill & dome", ...fillOnly(P.midnight)}),
    sparkle(-44, -50, 7, P.mist), sparkle(36, -64, 4, P.mist), sparkle(60, -20, 5, P.moonlight),
    circle(10, -30, 1.6, {name: "Field star", ...fillOnly(P.mist)}), circle(-70, -10, 1.4, {name: "Field star", ...fillOnly(P.mist)}),
  ], {name: "Dusk scene", clip: true});
  return group([scene, circle(0, 0, 100, {name: "Lens rim", ...strokeOnly(P.moonlight, 3)})], {name: "Ridge"});
}
