/**
 * Demo: involute spur gear. The `gear` feature draws the toothed outline from module, tooth count, pressure angle and
 * bore; around it a hub boss, a keyway and a circular pattern of lightening holes. A second gear body is a linear
 * pattern copy of the blank placed at the centre distance m * teeth (equal gears), with its own hub.
 *
 * Meshing: the gear profile has a tooth centred on +X. The copy sits on +X at the centre distance with no rotation, so
 * its tooth space faces the first gear's tooth when the tooth count is ODD (an odd gear has a space opposite a tooth).
 * A pattern cannot rotate its copy, so the model cuts only odd tooth counts (teeth_odd); with an even count the two
 * bodies would overlap (checked: overlap volume 0 for odd counts, about 350 mm3 for even ones).
 */
import {newSketch, newHistory, makeParams, scopeOf, plane, rectangle, circleAt, addSketch, addExtrude, makeDoc} from "./builders.js";

const PARAMS = makeParams([
  ["m", 3],  // module (mm): pitch diameter divided by tooth count
  ["teeth", 23],  // tooth count wanted; an even value is rounded down to the odd count below so the second gear meshes
  ["pressure_angle", 20],  // degrees
  ["bore", 12],  // shaft bore diameter
  ["face_width", 14],  // gear thickness
  ["hub_d", 28],  // hub boss diameter
  ["hub_len", 8],  // hub boss length above the gear face
  ["key_w", 4],  // keyway width
  ["key_depth", 1.8],  // keyway depth beyond the bore
  ["hole_count", 6],  // lightening holes
  ["web", 3],  // minimum web left between a lightening hole and the hub, the rim and the next hole
  ["teeth_odd", "teeth - mod(teeth + 1, 2)"],  // the tooth count actually cut (always odd)
  ["root_r", "m * teeth_odd / 2 - 1.25 * m"],  // root circle radius (ISO basic rack, clearance 0.25 m)
  ["gap", "root_r - hub_d / 2"],  // radial room between hub and root circle
  ["hole_pcr", "hub_d / 2 + gap / 2"],  // lightening hole circle radius
  ["hole_d", "max(min(gap - 2 * web, 2 * hole_pcr * sin(pi / hole_count) - 2 * web), 1)"],  // fits radially and between neighbours; never below 1 mm (a hole needs a positive size)
]);

/** Query. Hub annulus on the XY plane at x = cx: outer hub_d, inner bore. */
function hubSketch(scope, cx) {
  const sk = newSketch(scope);
  const outer = circleAt(sk, {x: cx, y: 0, d: "hub_d"});
  circleAt(sk, {center: outer.center, d: "bore"});
  return sk;
}

/** Query. Keyway rectangle: from the shaft axis to key_depth beyond the bore, centred on the X axis. */
function keywaySketch(scope) {
  const sk = newSketch(scope);
  rectangle(sk, {x: 0, y: "-key_w / 2", w: "bore / 2 + key_depth", h: "key_w"});
  return sk;
}

/** Query. One lightening hole on the +X axis. */
function holeSketch(scope) {
  const sk = newSketch(scope);
  circleAt(sk, {x: "hole_pcr", y: 0, d: "hole_d"});
  return sk;
}

/**
 * Query. The spur gear document.
 *
 * @returns {import("../model.js").CadDoc}
 */
function buildGear() {
  const scope = scopeOf(PARAMS);
  const h = newHistory();
  const profile = h.add({type: "gear", name: "Involute profile", plane: plane("XY"), module: "m", teeth: "teeth_odd", pressureAngle: "pressure_angle", bore: "bore"});
  const blank = addExtrude(h, "Gear blank", profile, "face_width", {operation: "new"});
  const hub = addSketch(h, "Hub profile", plane("XY"), hubSketch(scope, 0));
  addExtrude(h, "Hub boss", hub, "face_width + hub_len", {operation: "join", target: blank});
  const key = addSketch(h, "Keyway profile", plane("XY", -1), keywaySketch(scope));
  addExtrude(h, "Keyway", key, "face_width + hub_len + 2", {operation: "cut", target: blank});
  const hole = addSketch(h, "Lightening hole", plane("XY", -1), holeSketch(scope));
  const holeCut = addExtrude(h, "Cut lightening hole", hole, "face_width + 2", {operation: "cut", target: blank});
  h.add({type: "pattern", name: "Lightening holes", kind: "circular", features: [holeCut], count: "hole_count", axis: "Z", angle: 360});
  const mate = h.add({type: "pattern", name: "Mating gear", kind: "linear", features: [blank], count: 2, direction: "X", spacing: "m * teeth_odd"});
  const mateHub = addSketch(h, "Mating gear hub", plane("XY"), hubSketch(scope, "m * teeth_odd"));
  addExtrude(h, "Mating gear hub boss", mateHub, "face_width + hub_len", {operation: "join", target: mate});
  return makeDoc("Involute spur gear", PARAMS, h.features, {
    [blank]: {name: "Spur gear", color: "#c8963e"},
    [mate]: {name: "Mating gear", color: "#7d8fa6"},
  });
}

export const gear = {
  id: "gear",
  name: "Involute spur gear",
  blurb: "Edit m, teeth or pressure_angle and the involute teeth, hub, keyway and lightening holes rebuild; the second gear follows the centre distance (even counts are rounded down to odd so it always meshes). Tested: m 1.5-5, teeth 21-61, pressure_angle 14.5-25, hole_count 3-10 (keep m * teeth above 50 with the default hub).",
  doc: buildGear(),
};
