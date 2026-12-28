/**
 * Demo: chess bishop. One profile sketched on the XZ plane (sketch x = radius, sketch y = world Z) and revolved about the
 * sketch Y axis: a staircase of lines with tangent fillets for the foot, cove, stem, collar and neck, an ogive head (an
 * arc whose centre is off the axis, so it ends in a point) and a ball finial (an arc centred on the axis). Then a
 * diagonal slit cut across the head, a felt recess in the base and a fillet on the base edge (EdgeRef).
 * Every height is a fraction of `height`, so the piece scales as a whole.
 */
import {C, newSketch, newHistory, makeParams, scopeOf, plane, staircase, rotatedRectangle, circleAt, circleIntersections,
  addSketch, addExtrude, addRevolve, makeDoc} from "./builders.js";

const PARAMS = makeParams([
  ["height", 72],  // overall height of the piece (mm); the proportions below scale with it
  ["base_d", 30],  // base diameter
  ["stem_d", 11],  // narrowest stem diameter
  ["collar_d", 24],  // collar diameter
  ["neck_d", 12.5],  // neck diameter above the collar
  ["head_d", 21],  // widest diameter of the head
  ["ball_d", 6.5],  // finial ball diameter
  ["slit_w", 2],  // mitre slit width
  ["slit_angle", 40],  // slit slope below horizontal (degrees)
  ["recess_d", "base_d * 0.75"],  // felt recess diameter in the base
  ["recess_depth", 1],  // felt recess depth
  ["base_round", 0.8],  // fillet radius on the base's bottom edge
  ["base_r", "base_d / 2"],
  ["stem_r", "stem_d / 2"],
  ["collar_r", "collar_d / 2"],
  ["neck_r", "neck_d / 2"],
  ["head_r", "head_d / 2"],
  ["ball_r", "ball_d / 2"],
  ["z_plinth", "0.06 * height"],  // top of the base plinth
  ["z_collar", "0.38 * height"],  // underside of the collar
  ["z_collar_top", "z_collar + 0.04 * height"],  // top of the collar
  ["round_foot", "0.02 * height"],  // convex round of the plinth edge
  ["cove_r", "0.06 * height"],  // concave cove between plinth and stem
  ["flare_r", "0.035 * height"],  // concave flare between stem and collar
  ["rim_r", "0.012 * height"],  // convex rounds of the collar rim
  ["neck_fillet", "0.02 * height"],  // concave fillet between collar and neck
  ["ogive_r", "0.32 * height"],  // radius of the head arc
  ["ogive_off", "ogive_r - head_r"],  // its centre sits this far past the axis
  ["z_ball", "height - ball_r"],  // finial ball centre height (the ball tops out at height)
  ["z_head", "z_ball - 0.6 * ball_r - sqrt(ogive_r ^ 2 - ogive_off ^ 2)"],  // head arc centre height: its tip lands just inside the ball
  ["z_neck_end", "z_head - sqrt(ogive_r ^ 2 - (neck_r + ogive_off) ^ 2)"],  // where the neck meets the head arc
  ["slit_len", "head_d * 1.1"],
  ["slit_end_z", "0.74 * height"],  // slit centre line crosses the axis at this height
  ["slit_ux", "cos(slit_angle * pi / 180)"],  // slit direction (down and to the right)
  ["slit_uz", "-sin(slit_angle * pi / 180)"],
  ["slit_x0", "0.35 * head_r - slit_len * slit_ux + slit_w / 2 * slit_uz"],  // lower corner where the slit starts, outside the head
  ["slit_z0", "slit_end_z - slit_len * slit_uz - slit_w / 2 * slit_ux"],
]);

/** Query. The turned profile on the XZ plane, closed along the axis. */
function profileSketch(scope) {
  const sk = newSketch(scope);
  const origin = sk.point(0, 0);
  sk.add(C.ordinates(origin, 0, 0));
  const body = staircase(sk, origin, [
    {h: "base_r"}, {v: "z_plinth", r: "round_foot"}, {h: "stem_r", r: "cove_r"}, {v: "z_collar", r: "flare_r"},
    {h: "collar_r", r: "rim_r"}, {v: "z_collar_top", r: "rim_r"}, {h: "neck_r", r: "neck_fillet"}, {v: "z_neck_end", free: true},
  ]);
  const headCentre = sk.point("-ogive_off", "z_head");
  sk.add(C.ordinates(headCentre, "-ogive_off", "z_head"));
  const ballCentre = sk.point(0, "z_ball");
  sk.add(C.ordinates(ballCentre, 0, "z_ball"));
  const joint = circleIntersections([sk.v("-ogive_off"), sk.v("z_head")], sk.v("ogive_r"), [0, sk.v("z_ball")], sk.v("ball_r"))[0];
  const jointId = sk.point(...joint);
  const top = sk.point(0, "height");
  const ogive = sk.arc(headCentre, body.end, jointId, "ogive_r");
  const ball = sk.arc(ballCentre, jointId, top, "ball_r");
  sk.add(C.radius(ogive, "ogive_r"), C.radius(ball, "ball_r"), C.pointOnLine(top, "Y"));
  sk.line(top, origin);
  return sk;
}

/** Query. The slit: a thin rotated rectangle across the head, on the XZ plane. */
function slitSketch(scope) {
  const sk = newSketch(scope);
  rotatedRectangle(sk, {x: "slit_x0", y: "slit_z0", length: "slit_len", width: "slit_w", angle: "-slit_angle"});
  return sk;
}

/** Query. The felt recess circle on the XY plane. */
function recessSketch(scope) {
  const sk = newSketch(scope);
  circleAt(sk, {x: 0, y: 0, d: "recess_d"});
  return sk;
}

/**
 * Query. The bishop document.
 *
 * @returns {import("../model.js").CadDoc}
 */
function buildChess() {
  const scope = scopeOf(PARAMS);
  const h = newHistory();
  const profile = addSketch(h, "Turned profile", plane("XZ"), profileSketch(scope));
  const piece = addRevolve(h, "Turn the bishop", profile, {operation: "new"});
  const slit = addSketch(h, "Mitre slit", plane("XZ"), slitSketch(scope));
  addExtrude(h, "Cut mitre slit", slit, "head_d * 3", {direction: "symmetric", operation: "cut"});
  const recess = addSketch(h, "Felt recess", plane("XY"), recessSketch(scope));
  addExtrude(h, "Cut felt recess", recess, "recess_depth", {operation: "cut"});
  h.add({type: "fillet", name: "Round base edge", edges: [{p: [-15, 0, 0], t: [0, 1, 0]}], radius: "base_round"});
  return makeDoc("Chess bishop", PARAMS, h.features, {[piece]: {name: "Bishop", color: "#d9c7a0"}});
}

export const chess = {
  id: "chess",
  name: "Chess bishop",
  blurb: "A revolved bishop with a mitre slit. Change height to scale the whole piece, or base_d, collar_d, head_d and slit_angle to reshape it. Tested: height 45-140, base_d 24-40, stem_d 7-16, collar_d 18-32, head_d 16-28, slit_angle 25-60.",
  doc: buildChess(),
};
