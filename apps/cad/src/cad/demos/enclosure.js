/**
 * Demo: electronics enclosure with lid. The case hangs below the XY plane (its open top is ON the plane, so the shell's
 * FaceRef at the origin stays valid whatever the length, width or height). Rounded corners come from the sketch,
 * the screw posts from a 2 x 2 linear pattern, the vents from a slot pattern. The lid is a second body floating
 * lid_lift above the case with a lip that fits inside the walls and screw holes over the posts (lid_lift = 0 closes it).
 */
import {newSketch, newHistory, makeParams, scopeOf, plane, roundedRectangle, circleAt, slot, addSketch, addExtrude, makeDoc} from "./builders.js";

const PARAMS = makeParams([
  ["length", 100],  // outside length (X)
  ["width", 64],  // outside width (Y)
  ["height", 32],  // outside height of the case (Z, below the open top)
  ["wall", 2.4],  // wall and floor thickness
  ["corner_r", 8],  // vertical corner radius (keep it above 5)
  ["post_d", 7],  // screw post diameter
  ["screw_d", 2.6],  // pilot hole in the posts
  ["lid_t", 2.4],  // lid plate thickness
  ["lid_lift", 18],  // lid height above the case (0 = closed)
  ["lip_h", 3],  // how far the lid lip reaches into the case
  ["lip_t", 1.6],  // lip wall thickness
  ["fit_gap", 0.3],  // clearance between lip and case wall
  ["vent_count", 5],  // vent slots in the front wall
  ["vent_pitch", 6],  // distance between vent slots
  ["vent_w", 2.2],  // vent slot width
  ["vent_len", 14],  // vent slot length (vertical)
  ["cable_w", 10],  // cable notch width in the back wall
  ["notch_depth", 9],  // cable notch depth below the rim
  ["post_drop", "lip_h + 0.5"],  // posts stop this far below the rim, under the lip
  ["post_x", "length / 2 - corner_r + (corner_r - post_d / 2 - 0.5) * sqrt(2) / 2"],  // post centre, on the corner's diagonal
  ["post_y", "width / 2 - corner_r + (corner_r - post_d / 2 - 0.5) * sqrt(2) / 2"],
  ["lid_inset", "wall + fit_gap"],  // lip outline inset from the case outline
]);

/** Query. Rounded-rectangle outline of the case or the lid on the XY plane. */
function outlineSketch(scope) {
  const sk = newSketch(scope);
  roundedRectangle(sk, {w: "length", h: "width", r: "corner_r"});
  return sk;
}

/** Query. A screw post: annulus of outer post_d and inner screw_d at the first (-X, -Y) corner. */
function postSketch(scope) {
  const sk = newSketch(scope);
  const outer = circleAt(sk, {x: "-post_x", y: "-post_y", d: "post_d"});
  circleAt(sk, {center: outer.center, d: "screw_d"});
  return sk;
}

/** Query. The first vent slot on the XZ plane (x along X, y along Z), vertical, centred on the wall height. */
function ventSketch(scope) {
  const sk = newSketch(scope);
  slot(sk, {x: "-(vent_count - 1) * vent_pitch / 2", y: "-height / 2 - (vent_len - vent_w) / 2", length: "vent_len - vent_w", width: "vent_w", angle: 90});
  return sk;
}

/** Query. Cable notch on the XZ plane: a vertical U slot that runs up past the rim. */
function cableSketch(scope) {
  const sk = newSketch(scope);
  slot(sk, {x: 0, y: "-notch_depth + cable_w / 2", length: "notch_depth + cable_w", width: "cable_w", angle: 90});
  return sk;
}

/** Query. Lid lip: a rounded ring inset from the case outline by wall + fit_gap, lip_t thick. */
function lipSketch(scope) {
  const sk = newSketch(scope);
  roundedRectangle(sk, {w: "length - 2 * lid_inset", h: "width - 2 * lid_inset", r: "corner_r - lid_inset"});
  roundedRectangle(sk, {w: "length - 2 * (lid_inset + lip_t)", h: "width - 2 * (lid_inset + lip_t)", r: "corner_r - lid_inset - lip_t"});
  return sk;
}

/** Query. One lid screw clearance hole over the first post. */
function lidHoleSketch(scope) {
  const sk = newSketch(scope);
  circleAt(sk, {x: "-post_x", y: "-post_y", d: "screw_d + 1"});
  return sk;
}

/**
 * Query. The enclosure document.
 *
 * @returns {import("../model.js").CadDoc}
 */
function buildEnclosure() {
  const scope = scopeOf(PARAMS);
  const h = newHistory();
  const outline = addSketch(h, "Case outline", plane("XY"), outlineSketch(scope));
  const casing = addExtrude(h, "Case block", outline, "height", {direction: "reverse", operation: "new"});
  h.add({type: "shell", name: "Hollow case (open top)", faces: [{p: [0, 0, 0], n: [0, 0, 1]}], thickness: "wall"});
  const post = addSketch(h, "Screw post", plane("XY", "-height + wall / 2"), postSketch(scope));
  const postBody = addExtrude(h, "Post", post, "height - wall / 2 - post_drop", {operation: "join", target: casing});
  h.add({type: "pattern", name: "Four screw posts", kind: "linear", features: [postBody], count: 2, direction: "X", spacing: "2 * post_x", count2: 2, direction2: "Y", spacing2: "2 * post_y"});
  const vent = addSketch(h, "Vent slot", plane("XZ"), ventSketch(scope));
  const ventCut = addExtrude(h, "Cut vent slot", vent, "width / 2 + 1", {operation: "cut", target: casing});
  h.add({type: "pattern", name: "Vent array", kind: "linear", features: [ventCut], count: "vent_count", direction: "X", spacing: "vent_pitch"});
  const cable = addSketch(h, "Cable notch", plane("XZ"), cableSketch(scope));
  addExtrude(h, "Cut cable notch", cable, "width / 2 + 1", {direction: "reverse", operation: "cut", target: casing});
  const lidOutline = addSketch(h, "Lid outline", plane("XY", "lid_lift"), outlineSketch(scope));
  const lid = addExtrude(h, "Lid plate", lidOutline, "lid_t", {operation: "new"});
  const lip = addSketch(h, "Lid lip", plane("XY", "lid_lift"), lipSketch(scope));
  addExtrude(h, "Lid lip ring", lip, "lid_t / 2", {direction: "two", distance2: "lip_h", operation: "join", target: lid});
  const lidHole = addSketch(h, "Lid screw hole", plane("XY", "lid_lift - lip_h - 1"), lidHoleSketch(scope));
  const lidCut = addExtrude(h, "Cut lid screw hole", lidHole, "lip_h + lid_t + 2", {operation: "cut", target: lid});
  h.add({type: "pattern", name: "Four lid holes", kind: "linear", features: [lidCut], count: 2, direction: "X", spacing: "2 * post_x", count2: 2, direction2: "Y", spacing2: "2 * post_y"});
  return makeDoc("Electronics enclosure", PARAMS, h.features, {
    [casing]: {name: "Case", color: "#4a6fa5"},
    [lid]: {name: "Lid", color: "#e9a23b"},
  });
}

export const enclosure = {
  id: "enclosure",
  name: "Electronics enclosure with lid",
  blurb: "Two bodies: a shelled case with screw posts, vents and a cable notch, and a lid with a fitting lip. Try length, width, height, wall, vent_count, or set lid_lift to 0 to close the box. Tested: length 90-200, width 55-150, height 24-90, wall 1.2-4.5, corner_r 5-16, vent_count 2-8 (the lid lip can fail on a single jump to a very small box; edit in steps).",
  doc: buildEnclosure(),
};
