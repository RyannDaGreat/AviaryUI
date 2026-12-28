/**
 * Demo: weld-neck pipe flange. One polygon (radius, height) on the XZ plane is revolved about the sketch Y axis (world Z):
 * raised face, flange plate, conical hub and pipe. A gasket groove is a second revolve (cut), the bolt holes a circular
 * pattern; the hub fillet and the rim chamfers are 3D features picked with EdgeRefs (the pipe-end chamfer is drawn in the
 * profile instead: an EdgeRef at the pipe end would break when pipe_len changes).
 * The raised face sits below the XY plane (z from -raised_h to 0), the flange plate on it.
 */
import {newSketch, newHistory, makeParams, scopeOf, plane, polygonByOrdinates, rectangle, circleAt, addSketch, addExtrude,
  addRevolve, makeDoc} from "./builders.js";

const PARAMS = makeParams([
  ["pipe_od", 60],  // pipe outside diameter
  ["pipe_id", 48],  // bore
  ["flange_d", 120],  // flange outside diameter
  ["flange_t", 16],  // flange plate thickness
  ["hub_d", 76],  // hub diameter where it meets the plate
  ["taper_h", 18],  // height of the hub taper
  ["pipe_len", 40],  // straight pipe above the taper
  ["raised_d", 88],  // raised face diameter
  ["raised_h", 3],  // raised face height
  ["bolt_count", 8],  // bolt holes
  ["bolt_circle_d", 96],  // bolt circle diameter
  ["bolt_d", 13],  // bolt hole diameter
  ["groove_d", 70],  // gasket groove mean diameter on the raised face
  ["groove_w", 4],  // groove width
  ["groove_depth", 1.5],  // groove depth
  ["hub_fillet", 4],  // fillet where the hub meets the plate
  ["pipe_chamfer", 1.5],  // chamfer of the pipe's outer end edge (drawn in the profile, so it follows pipe_len)
  ["rim_chamfer", 1.2],  // chamfer of the flange rim edges
  ["bore_r", "pipe_id / 2"],
  ["pipe_r", "pipe_od / 2"],
  ["flange_r", "flange_d / 2"],
  ["hub_r", "hub_d / 2"],
  ["raised_r", "raised_d / 2"],
  ["z_top", "flange_t + taper_h + pipe_len"],  // top of the pipe
]);

/** Query. Cross-section on the XZ plane (x = radius, y = height), every corner located by ordinate dimensions. */
function profileSketch(scope) {
  const sk = newSketch(scope);
  polygonByOrdinates(sk, [
    ["bore_r", "-raised_h"], ["raised_r", "-raised_h"], ["raised_r", 0], ["flange_r", 0], ["flange_r", "flange_t"],
    ["hub_r", "flange_t"], ["pipe_r", "flange_t + taper_h"], ["pipe_r", "z_top - pipe_chamfer"], ["pipe_r - pipe_chamfer", "z_top"], ["bore_r", "z_top"],
  ]);
  return sk;
}

/** Query. Gasket groove cross-section on the XZ plane: a rectangle that starts below the raised face so the cut is clean. */
function grooveSketch(scope) {
  const sk = newSketch(scope);
  rectangle(sk, {x: "groove_d / 2 - groove_w / 2", y: "-raised_h - 1", w: "groove_w", h: "groove_depth + 1"});
  return sk;
}

/** Query. One bolt hole on the XY plane at the bolt circle. */
function boltSketch(scope) {
  const sk = newSketch(scope);
  circleAt(sk, {x: "bolt_circle_d / 2", y: 0, d: "bolt_d"});
  return sk;
}

/**
 * Query. The flange document.
 *
 * @returns {import("../model.js").CadDoc}
 */
function buildFlange() {
  const scope = scopeOf(PARAMS);
  const h = newHistory();
  const profile = addSketch(h, "Flange profile", plane("XZ"), profileSketch(scope));
  const body = addRevolve(h, "Revolve flange", profile, {operation: "new"});
  h.add({type: "fillet", name: "Hub fillet", edges: [{p: [-38, 0, 16], t: [0, 1, 0]}], radius: "hub_fillet"});
  h.add({type: "chamfer", name: "Flange rim chamfer", edges: [{p: [-60, 0, 0], t: [0, 1, 0]}, {p: [-60, 0, 16], t: [0, 1, 0]}], distance: "rim_chamfer"});
  const groove = addSketch(h, "Gasket groove profile", plane("XZ"), grooveSketch(scope));
  addRevolve(h, "Cut gasket groove", groove, {operation: "cut", target: body});
  const bolt = addSketch(h, "Bolt hole", plane("XY", "-raised_h - 1"), boltSketch(scope));
  const boltCut = addExtrude(h, "Cut bolt hole", bolt, "raised_h + flange_t + 2", {operation: "cut", target: body});
  h.add({type: "pattern", name: "Bolt circle", kind: "circular", features: [boltCut], count: "bolt_count", axis: "Z", angle: 360});
  return makeDoc("Pipe flange", PARAMS, h.features, {[body]: {name: "Weld-neck flange", color: "#8fa3ad"}});
}

export const flange = {
  id: "flange",
  name: "Pipe flange",
  blurb: "A weld-neck flange: change bolt_count, bolt_circle_d, flange_d or the pipe sizes and the hub, groove and bolt circle follow. Tested: bolt_count 3-16, flange_d 105-140 (the rim EdgeRefs), pipe_len 10-100, taper_h 6-34, flange_t 10-24, pipe_od 42-70 with pipe_id 6-12 mm smaller.",
  doc: buildFlange(),
};
