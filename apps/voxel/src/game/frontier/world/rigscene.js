/**
 * One BEAT of a live act, as a pure function of the seconds into it: a person walks with empty hands, holds a thing, takes a thing from where it lies, puts it down at a place, or strikes with a tool.
 * The live trades (workview.js, pitview.js, ...) keep the sim's state and say which beat a person is in and how long; this file says what the body and the thing look like then. It is the live
 * counterpart of rigacts.js `sceneAt` (which plays a fixed sequence): the same takeAt, putAt and strikeAt, but for one beat at a time, with places given in the WORLD and the person at any spot.
 * Nothing here touches a mesh.
 *
 * HEIGHTS: every y a beat is given (a place's, a surface's) is measured up from the ground the person stands on (the soles' level at the station): the live layer subtracts the ground height first.
 *
 * Glossary: beat ={kind: "free"|"hold"|"take"|"put"|"strike", st, ...}; st = the station {x, z, yaw} of the person (yaw 0 faces -z); place = where a thing lies, {pos: [x, y, z], rot: [rx, ry, rz]} in the
 * WORLD (pos is the thing's frame origin: the grip of a tool, the middle of a log; rot is the node rotation: Euler XYZ, as people/limbs.js); root frame = the person's own (people/limbs.js);
 * held frame = where a held thing is, in the root frame (the live layer hangs the mesh on the figure there).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {strikeAt, TAKE_SECONDS, footTargets, toRoot, surfaceInRoot} from "./rigacts.js";
import {takeAt, putAt, holdFrame, stanceFigure, poseFigure, mixFrame, mix, ease01} from "../../people/handwork.js";
import {climbFigure} from "./rigclimb.js";
import {eulerMatrix, eulerOf, mul, transpose} from "../../people/limbs.js";
import {swingAt} from "./rigswing.js";

/** Radians the free arms swing front and back at the most while walking, and how far (blocks) a walked distance of one stride moves the swing round once (rigacts.js STRIDE is 0.5 a step). Not approved by owner. */
const ARM_SWING = 0.5, ARM_SWING_PERIOD = 1.0;
/** The arms of a person standing with nothing in the hands: the same as handwork.js HANG. */
const HANG = {L: {rot: [0.1, 0, -0.05], flex: 0.2}, R: {rot: [0.1, 0, 0.05], flex: 0.2}};

/**
 * Pure function. The rig of a body drawn at a scale (a youth is 0.88 of an adult: ages.js): every length of the rig times the scale, so a plan worked out in the world reaches what a scaled figure can reach.
 * The angles it gives are the angles of the figure; its hip drop and held frames are in scaled blocks (divide by the scale for the figure's own root frame).
 * @param {object} rig - people/limbs.js rigOfParts @param {number} scale @returns {object}
 * @example scaledRig({hipY: 0.4, upper: 0.17, hip: {L: [-0.13, 0.4, 0]}}, 0.5).hipY // 0.2
 */
export function scaledRig(rig, scale) {
  const by = v => Array.isArray(v) ? v.map(by) : typeof v === "number" ? v * scale : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, by(x)])) : v;
  return by(rig);
}

/**
 * Pure function. A place given in the world, in the root frame of a station: the position turned and moved to the person's own frame, and the rotation relative to the person's facing.
 *
 * @param {{x: number, z: number, yaw: number}} st @param {{pos: number[], rot: number[]}} place - world (pos [x, y, z] with y the height above the soles; rot Euler XYZ)
 * @returns {{pos: number[], rot: number[]}}
 * @example placeInRoot({x: 0, z: 0, yaw: 0}, {pos: [1, 0.5, -2], rot: [0, 0, 0]}) // {pos: [1, 0.5, -2], rot: [0, 0, 0]}
 */
export function placeInRoot(st, place) {
  const rot = eulerOf(mul(transpose(eulerMatrix([0, st.yaw, 0])), eulerMatrix(place.rot)));
  return {pos: toRoot(st, [place.pos[0], 0, place.pos[2]]).map((v, i) => (i === 1 ? place.pos[1] : v)), rot};
}

/**
 * Pure function. The figure of a person walking with empty hands, or standing: the feet swing by the distance walked, the arms swing against the legs.
 * @param {object} rig @param {number} walked - blocks walked since the last stop (0: standing) @returns {object} poseFigure result
 */
export function walkFigure(rig, walked) {
  const swing = walked ? Math.sin((walked / ARM_SWING_PERIOD) * Math.PI) * ARM_SWING : 0;
  return poseFigure(rig, {feet: footTargets(rig, walked), arms: {L: {rot: [HANG.L.rot[0] - swing, 0, HANG.L.rot[2]], flex: HANG.L.flex}, R: {rot: [HANG.R.rot[0] + swing, 0, HANG.R.rot[2]], flex: HANG.R.flex}}});
}

/** Seconds a thing takes to go from the arms to the back or from the back to the arms, and blocks it rises on the way (over the shoulder). Not approved by owner. */
export const WEAR_SECONDS = 0.9, WEAR_ARC = 0.25;

/** Pure function. A figure's angles mixed from one to another `k` of the way. @param {{angles: object, drop: number}} a @param {{angles: object, drop: number}} b */
const mixFigure = (a, b, k) => ({...b, angles: Object.fromEntries(Object.keys(b.angles).map(n => [n, mix(a.angles[n], b.angles[n], k)])), drop: a.drop + (b.drop - a.drop) * k});

/**
 * Pure function. The figure and the frame of a thing being put on the back or taken off it: the thing goes from its hold to the other (over the shoulder: it rises WEAR_ARC on the way), the arms from where they hold it to hanging, or the reverse.
 * @param {object} rig @param {{thing: string, from: string, to: string}} beat - holds (handwork.js THINGS) @param {number} t - seconds into the beat
 * @returns {{fig: object, frame: {pos: number[], rot: number[]}}}
 */
export function wearAt(rig, {thing, from, to}, t) {
  const A = holdFrame(rig, thing, from), B = holdFrame(rig, thing, to), k = ease01(t / WEAR_SECONDS), figOf = h => Object.keys(h.grips).length ? stanceFigure(rig, h.grips, footTargets(rig, 0)).fig : walkFigure(rig, 0);
  const frame = mixFrame(A.frame, B.frame, k);
  return {fig: mixFigure(figOf(A), figOf(B), k), frame: {...frame, pos: [frame.pos[0], frame.pos[1] + WEAR_ARC * Math.sin(Math.PI * k), frame.pos[2]]}};
}

/**
 * Pure function. Seconds a beat lasts (a take or a put has an end; a strike with unknown strokes, a hold and a walk go on).
 * @param {{kind: string}} beat @returns {number} Infinity for a beat that goes on
 * @example beatSeconds({kind: "take"}) // 1.4
 */
export function beatSeconds(beat) {
  if (beat.kind === "take") return TAKE_SECONDS.close + TAKE_SECONDS.lift;
  if (beat.kind === "put") return TAKE_SECONDS.open + TAKE_SECONDS.retreat;
  if (beat.kind === "wear") return WEAR_SECONDS;
  return Infinity;
}

/**
 * Pure function. The whole figure and the held thing for a beat `t` seconds into it.
 *
 * @param {object} rig - people/limbs.js rigOfParts
 * @param {object} beat - free: {walked}; hold: {thing, hold, walked}; take and put: {thing, hold, place} (take: the thing lies at `place` until the hand closes; put: it goes to `place` and the hand opens);
 *   strike: {tool, spec, strikes} (spec as rigacts.js strikeAt, with the surface in the WORLD and the hand points in the root frame); every kind has st = {x, z, yaw}
 * @param {number} t - seconds into the beat
 * @returns {{fig: object, held: {frame: {pos: number[], rot: number[]}}|null, attached: boolean, hit: boolean, clear: number|null, ok: boolean}}
 *   held = where the thing is in the person's hands (root frame) or null when it is not in a hand; attached = the hand has the thing (a take: from the close on; a put: until the open); hit = a strike's head is on the surface
 * @example beatSeconds({kind: "put"}) // 1.5
 */
export function beatAt(rig, beat, t) {
  const {kind, st} = beat;
  if (kind === "free") return {fig: walkFigure(rig, beat.walked ?? 0), held: null, attached: false, hit: false, clear: null, ok: true};
  if (kind === "hold") {
    const h = holdFrame(rig, beat.thing, beat.hold), made = stanceFigure(rig, h.grips, footTargets(rig, beat.walked ?? 0));
    return {fig: made.fig, held: {frame: h.frame}, attached: true, hit: false, clear: null, ok: made.frameOk};
  }
  if (kind === "take" || kind === "put") {
    const place = placeInRoot(st, beat.place);
    const r = kind === "take" ? takeAt(rig, {thing: beat.thing, hold: beat.hold, place, close: TAKE_SECONDS.close, lift: TAKE_SECONDS.lift}, t) : putAt(rig, {thing: beat.thing, hold: beat.hold, place, open: TAKE_SECONDS.open, retreat: TAKE_SECONDS.retreat}, t);
    return {fig: r.fig, held: r.attached ? {frame: r.frame} : null, attached: r.attached, hit: false, clear: null, ok: r.ok};
  }
  if (kind === "climb") {
    const fig = climbFigure(rig, beat.rungs), h = beat.held ? holdFrame(rig, beat.held.thing, beat.held.hold) : null;
    return {fig, held: h && {frame: h.frame}, attached: !!h, hit: false, clear: null, ok: Object.values(fig.flags).every(f => !f.length)};
  }
  if (kind === "wear") { const r = wearAt(rig, beat, t); return {fig: r.fig, held: {frame: r.frame}, attached: true, hit: false, clear: null, ok: true}; }
  if (kind === "strike") {
    const r = strikeAt(rig, {...beat.spec, tool: beat.tool, strikes: beat.strikes, surface: surfaceInRoot(st, beat.spec.surface)}, t);
    return {fig: r.fig, held: {frame: r.frame}, attached: true, hit: r.hit, clear: r.clear, ok: r.ok};
  }
  if (kind === "swing") {
    const r = swingAt(rig, {style: beat.style, tool: beat.tool}, t);
    return {fig: r.fig, held: {frame: r.frame}, attached: true, hit: r.hit, clear: null, ok: r.ok};
  }
  throw new Error(`rigscene: unknown beat kind "${kind}"`);
}
