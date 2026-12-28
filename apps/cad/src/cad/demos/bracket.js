/**
 * Demo: mounting bracket. An L profile extruded symmetrically about the XZ plane, bend fillets (EdgeRefs), plan-view
 * corner trim, a row of mounting holes (linear pattern), a triangular gusset rib and a slotted hole in the wall.
 * The bend fillets and the rib follow the parameters; see the blurb for the ranges that were tested.
 */
import {C, newSketch, newHistory, makeParams, scopeOf, plane, polygonByOrdinates, circleAt, slot, roundedRectangle,
  addSketch, addExtrude, makeDoc} from "./builders.js";

const PARAMS = makeParams([
  ["width", 60],  // bracket width along Y (mm)
  ["depth", 45],  // length of the base leg along X
  ["height", 50],  // height of the wall along Z
  ["thickness", 5],  // sheet thickness of both legs
  ["bend_r", 6],  // inner bend radius (the outer radius is bend_r + thickness)
  ["corner_r", 8],  // plan-view rounding of the free corners of the base
  ["hole_d", 6],  // mounting hole and slot width
  ["hole_count", 3],  // holes in the base row (2 or more)
  ["hole_edge", 10],  // distance of the hole row from the base edges
  ["hole_pitch", "(width - 2 * hole_edge) / (hole_count - 1)"],  // spacing so the end holes sit hole_edge from the sides
  ["rib_len", "depth * 0.45"],  // gusset length along the base
  ["rib_h", "height * 0.5"],  // gusset height up the wall
  ["rib_t", 5],  // gusset thickness
  ["slot_len", 24],  // slotted hole length in the wall
]);

/** Query. The L-shaped profile on the XZ plane (x along the base, y up the wall), outer corner at the origin. */
function profileSketch(scope) {
  const sk = newSketch(scope);
  polygonByOrdinates(sk, [[0, 0], ["depth", 0], ["depth", "thickness"], ["thickness", "thickness"], ["thickness", "height"], [0, "height"]]);
  return sk;
}

/** Query. Rounded rectangle on XY that trims only the free corners of the base (its wall side overhangs the part). */
function cornerTrimSketch(scope) {
  const sk = newSketch(scope);
  roundedRectangle(sk, {w: "depth + 2 * corner_r", h: "width", r: "corner_r", cx: "(depth - 2 * corner_r) / 2", cy: 0});
  return sk;
}

/** Query. One mounting hole (the first of the row) on the XY plane. */
function holeSketch(scope) {
  const sk = newSketch(scope);
  circleAt(sk, {x: "depth - hole_edge", y: "-(hole_count - 1) * hole_pitch / 2", d: "hole_d"});
  return sk;
}

/** Query. The gusset triangle on the XZ plane; its legs reach into both plates so it fuses cleanly. */
function ribSketch(scope) {
  const sk = newSketch(scope);
  polygonByOrdinates(sk, [["thickness", "thickness / 2"], ["rib_len", "thickness / 2"], ["rib_len", "thickness"], ["thickness", "rib_h"]]);
  return sk;
}

/** Query. The slotted hole in the wall, on the YZ plane (x along Y, y up the wall), centred on the wall. */
function slotSketch(scope) {
  const sk = newSketch(scope);
  slot(sk, {x: "-slot_len / 2", y: "(height + rib_h) / 2 + hole_d / 2", length: "slot_len", width: "hole_d"});
  return sk;
}

/**
 * Query. The mounting bracket document.
 *
 * @returns {import("../model.js").CadDoc}
 */
function buildBracket() {
  const scope = scopeOf(PARAMS);
  const h = newHistory();
  const profile = addSketch(h, "L profile", plane("XZ"), profileSketch(scope));
  const body = addExtrude(h, "Bracket body", profile, "width", {direction: "symmetric", operation: "new"});
  h.add({type: "fillet", name: "Bend fillet (inner)", edges: [{p: [5, 0, 5], t: [0, 1, 0]}], radius: "bend_r"});
  h.add({type: "fillet", name: "Bend fillet (outer)", edges: [{p: [0, 0, 0], t: [0, 1, 0]}], radius: "bend_r + thickness"});
  const trim = addSketch(h, "Corner trim", plane("XY"), cornerTrimSketch(scope));
  addExtrude(h, "Round base corners", trim, "height * 2", {direction: "symmetric", operation: "intersect"});
  const hole = addSketch(h, "Hole position", plane("XY"), holeSketch(scope));
  const cut = addExtrude(h, "Mounting hole", hole, "thickness * 2", {operation: "cut"});
  h.add({type: "pattern", name: "Hole row", kind: "linear", features: [cut], count: "hole_count", direction: "Y", spacing: "hole_pitch"});
  const rib = addSketch(h, "Gusset profile", plane("XZ"), ribSketch(scope));
  addExtrude(h, "Gusset rib", rib, "rib_t", {direction: "symmetric", operation: "join"});
  const slotted = addSketch(h, "Slot profile", plane("YZ"), slotSketch(scope));
  addExtrude(h, "Slotted hole", slotted, "thickness + 1", {operation: "cut"});
  return makeDoc("Mounting bracket", PARAMS, h.features, {[body]: {name: "Mounting bracket", color: "#4f8ef7"}});
}

export const bracket = {
  id: "bracket",
  name: "Mounting bracket",
  blurb: "Change width, thickness, bend_r or hole_count and watch the fillets, hole row and gusset follow. Tested: width 30-150, depth 25-130, height 25-140, thickness 2-8, bend_r 0.5-20, hole_count 2-10, hole_d 2-10.",
  doc: buildBracket(),
};
