/**
 * Demo: sketch lab. A plate whose outline is two circles joined by tangent lines, cut by a tilted slot, an equilateral
 * ring of holes on a construction circle, a symmetric hole pair, concentric holes and a spline pocket. It exists to show
 * the constraint solver: tangent, equal, symmetric, concentric (a shared centre point), angle, point-on-circle,
 * construction geometry and reference (non-driving) dimensions, all driven by parameters.
 */
import {C, newSketch, newHistory, makeParams, scopeOf, plane, circleAt, slot, addSketch, addExtrude, makeDoc} from "./builders.js";

const PARAMS = makeParams([
  ["span", 110],  // centre distance of the two end circles
  ["big_r", 28],  // radius of the left end circle
  ["small_r", 18],  // radius of the right end circle
  ["thickness", 8],  // plate thickness
  ["bore_d", 12],  // centre bore of the big end
  ["pcd", 36],  // construction circle diameter for the three holes
  ["tri_d", 5],  // diameter of the three holes (and the centre hole of the small end is tri_d + 3)
  ["slot_cx", -22],  // slot centre, X
  ["slot_len", 16],  // slot length, centre to centre
  ["slot_w", 7],  // slot width
  ["slot_angle", 20],  // slot angle from the X axis (degrees)
  ["sym_x", 30],  // symmetric pair: X of both holes
  ["sym_y", 10],  // symmetric pair: |Y|
  ["sym_d", 6],  // symmetric pair: diameter
  ["kidney_x", 4],  // spline pocket centre, X
  ["kidney_a", 12],  // spline pocket half length
  ["kidney_b", 8],  // spline pocket half height
  ["ring_d", 26],  // outer diameter of the ring pocket around the small end
  ["ring_w", 3],  // ring pocket width
  ["pocket_depth", 3],  // depth of the pockets
  ["edge_chamfer", 1.5],  // chamfer on the top outline edges
]);

const KIDNEY_UNIT = [[1, 0], [0.5, 1], [-0.4, 0.75], [-1, 0], [-0.5, -1.1], [0.5, -1]];  // closed spline through-points, in units of (kidney_a, kidney_b): a bean shape

/** Query. The belt outline: arcs on both end circles joined by the two external tangent lines; one reference length. */
function outlineSketch(scope) {
  const sk = newSketch(scope);
  const [R, r, a] = [sk.v("big_r"), sk.v("small_r"), sk.v("span") / 2];
  const nx = (R - r) / (2 * a), ny = Math.sqrt(1 - nx * nx);  // unit normal of the top tangent line
  const c1 = sk.point(-a, 0), c2 = sk.point(a, 0);
  const t1Top = sk.point(-a + R * nx, R * ny), t1Bottom = sk.point(-a + R * nx, -R * ny);
  const t2Top = sk.point(a + r * nx, r * ny), t2Bottom = sk.point(a + r * nx, -r * ny);
  const left = sk.arc(c1, t1Top, t1Bottom, "big_r"), right = sk.arc(c2, t2Bottom, t2Top, "small_r");
  const top = sk.line(t1Top, t2Top), bottom = sk.line(t1Bottom, t2Bottom);
  sk.add(C.tangent(top, left), C.tangent(top, right), C.tangent(bottom, left), C.tangent(bottom, right));
  sk.add(C.radius(left, "big_r"), C.radius(right, "small_r"));
  sk.add(C.ordinates(c1, "-span / 2", 0), C.ordinates(c2, "span / 2", 0));
  sk.add(C.ref(C.distance(c1, c2, 2 * a)), C.ref(C.length(top, Math.hypot((a + r * nx) - (-a + R * nx), r * ny - R * ny))));
  return sk;
}

/**
 * Command (adds to the sketch). Three holes on a construction circle, equally spaced: the hole centres lie on the circle
 * (point on circle), the three chords are equal (equal), one hole sits on the X axis, all three have equal diameters.
 * The circle is concentric with the bore (they share the centre point).
 *
 * @param {Object} sk
 * @param {string} centre - Point id of the bore centre
 * @param {number} centreX - Stored X of that centre
 */
function equilateralHoles(sk, centre, centreX) {
  const pcr = sk.v("pcd") / 2, third = (2 * Math.PI) / 3;
  const ring = circleAt(sk, {center: centre, d: "pcd", construction: true});
  const spots = [0, 1, 2].map(i => sk.point(centreX + pcr * Math.cos(i * third), pcr * Math.sin(i * third)));
  const holes = spots.map(p => sk.circle(p, "tri_d / 2"));
  const chords = spots.map((p, i) => sk.line(p, spots[(i + 1) % 3], {construction: true}));
  sk.add(spots.map(p => C.pointOnCircle(p, ring.circle)));
  sk.add(C.pointOnLine(spots[0], "X"), C.equal(chords[0], chords[1]), C.equal(chords[1], chords[2]));
  sk.add(C.diameter(holes[0], "tri_d"), C.equal(holes[0], holes[1]), C.equal(holes[0], holes[2]));
}

/** Query. Through cuts: bore + equilateral holes, tilted slot, symmetric hole pair, concentric hole in the small end. */
function cutSketch(scope) {
  const sk = newSketch(scope);
  const bore = circleAt(sk, {x: "-span / 2", y: 0, d: "bore_d"});
  equilateralHoles(sk, bore.center, sk.v("-span / 2"));
  const slotMade = slot(sk, {x: `slot_cx - slot_len / 2 * cos(slot_angle * pi / 180)`, y: `-slot_len / 2 * sin(slot_angle * pi / 180)`,
    length: "slot_len", width: "slot_w", angle: "slot_angle"});
  sk.add(C.ref(C.angle("X", slotMade.axis, sk.v("slot_angle"))));
  const upper = sk.point("sym_x", "sym_y"), lower = sk.point("sym_x", "-sym_y");
  const holeUp = sk.circle(upper, "sym_d / 2"), holeDown = sk.circle(lower, "sym_d / 2");
  sk.add(C.ordinates(upper, "sym_x", "sym_y"), C.symmetric(upper, lower, "X"), C.diameter(holeUp, "sym_d"), C.equal(holeUp, holeDown));
  sk.add(C.ref(C.distance(upper, lower, 2 * sk.v("sym_y"))));
  circleAt(sk, {x: "span / 2", y: 0, d: "tri_d + 3"});
  return sk;
}

/** Query. Pockets: a spline bean and a ring around the small end (two concentric circles). */
function pocketSketch(scope) {
  const sk = newSketch(scope);
  const points = KIDNEY_UNIT.map(([ux, uy]) => {
    const [x, y] = [`kidney_x + ${ux} * kidney_a`, `${uy} * kidney_b`];
    const p = sk.point(x, y);
    sk.add(C.ordinates(p, x, y));
    return p;
  });
  sk.spline(points, true);
  const outer = circleAt(sk, {x: "span / 2", y: 0, d: "ring_d"});
  circleAt(sk, {center: outer.center, d: "ring_d - 2 * ring_w"});
  return sk;
}

/**
 * Query. The sketch lab document.
 *
 * @returns {import("../model.js").CadDoc}
 */
function buildLab() {
  const scope = scopeOf(PARAMS);
  const h = newHistory();
  const outline = addSketch(h, "Belt outline", plane("XY"), outlineSketch(scope));
  const plate = addExtrude(h, "Plate", outline, "thickness", {operation: "new"});
  h.add({type: "chamfer", name: "Chamfer top edges", edges: [{p: [-83, 0, 8], t: [0, 1, 0]}, {p: [73, 0, 8], t: [0, 1, 0]}, {p: [2.091, 22.905, 8], t: [-0.996, 0.091, 0]}, {p: [2.091, -22.905, 8], t: [0.996, 0.091, 0]}], distance: "edge_chamfer"});
  const cuts = addSketch(h, "Holes and slots", plane("XY", -1), cutSketch(scope));
  addExtrude(h, "Cut holes and slots", cuts, "thickness + 2", {operation: "cut", target: plate});
  const pockets = addSketch(h, "Pockets", plane("XY", "thickness"), pocketSketch(scope));
  addExtrude(h, "Cut pockets", pockets, "pocket_depth", {direction: "reverse", operation: "cut", target: plate});
  return makeDoc("Sketch lab", PARAMS, h.features, {[plate]: {name: "Plate", color: "#6fae8c"}});
}

export const lab = {
  id: "lab",
  name: "Sketch lab",
  blurb: "A plate that shows off the constraint solver: tangent outline, equal-chord hole ring on a construction circle, symmetric pair, angled slot, spline pocket and reference dimensions. Open the sketches and edit span, pcd, slot_angle or sym_y. Tested one at a time: span 96-124, big_r 24-32, small_r 14-22, thickness 5-12, pcd 30-42, slot_angle 0-60, sym_y 7-14 (span and big_r together can break the chamfer edge references).",
  doc: buildLab(),
};
