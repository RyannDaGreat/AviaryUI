/**
 * Hand work of a person: posing the whole figure from a plan (feet planted, torso leaned and turned, hands on points), and the three moves every act is built from:
 * TAKE an object from a place (reach, the hand closes on it, lift it into a hold), HOLD it (one hand, two hands or on the shoulder), PUT it down at a place (carry it there, the hand opens on the spot).
 *
 * An object is never glued to a body: it has a frame (position and node rotation in the figure's ROOT frame, people/limbs.js) that sits at its place until the hand closes, then follows the hand,
 * then sits at the new place when the hand opens. The hands are always solved to grip points of the object's frame, so the grip and the hand are the same point at every frame (`takeAt`/`putAt`
 * return `attached` so the caller can move the real mesh from the world to the hand on that frame, and back).
 *
 * Glossary: plan = the figure's whole stance for one frame (see poseFigure); frame = {pos, rot} of an object in the root frame; grips = points of the object (in its own frame) where a hand holds it;
 * hold = how it is carried ("one_hand", "two_hands" or "shoulder"); close/open = the frame the hand grips / lets go.
 */
import {settleJoints} from "./joints.js";
import {apply, eulerMatrix, add, sub, length, solveArm, solveLeg, scale, shoulderAt} from "./limbs.js";

/** Radians the torso may lean forward when reaching for something low: about 70 degrees; past it the shoulders are lower than the hips and the plan is flagged instead. Technical limit of the box torso. */
export const MAX_LEAN = 1.2;
/** Most the hips may sink (blocks) when crouching to reach: half the leg length of an adult gnome (0.4): the thighs are then flat. */
export const MAX_DROP = 0.2;
/** Blocks a hand may be off its grip before a pick-up or put-down is reported as missed (numerical noise only: the helper solves exactly or flags). */
export const GRIP_TOLERANCE = 1e-3;

/** Pure function. Smooth step 0..1. @example ease01(0.5) // 0.5 */
export const ease01 = k => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
/** Pure function. Linear blend of two numbers or equal-length arrays. @example mix([0, 2], [2, 4], 0.5) // [1, 3] */
export const mix = (a, b, k) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * k) : a + (b - a) * k;

/** Pure function. A point of an object in the root frame. @param {{pos: number[], rot: number[]}} frame @param {number[]} local @example atFrame({pos: [0, 1, 0], rot: [0, 0, 0]}, [0, 0.5, 0]) // [0, 1.5, 0] */
export const atFrame = (frame, local) => add(frame.pos, apply(eulerMatrix(frame.rot), local));
/** Pure function. A blend of two frames (position and rotation angles; the turns used here are small enough that blending the angles is right). */
export const mixFrame = (a, b, k) => ({pos: mix(a.pos, b.pos, k), rot: mix(a.rot, b.rot, k)});

/**
 * Pure function. The node angles of a whole figure for a plan: feet planted on the ground points given, the hips sunk, the torso leaned and turned, each hand on a point (or hanging).
 *
 * @param {object} rig - rigOfParts
 * @param {{lean?: number, turn?: number, drop?: number, head?: number[], feet?: {L: number[], R: number[]}, arms: {L: object, R: object}}} plan - lean: forward radians; turn: torso yaw; drop: blocks the hips sink; head: [pitch forward, yaw];
 *   feet: [x, z] of each sole on the ground (default: under the hips); arms: per side {at: [x, y, z]} (a point in the root frame, tip optional) or {rot: [rx, ry, rz], flex} (free hang)
 * @returns {{angles: Record<string, number[]>, drop: number, flags: Record<string, string[]>, miss: Record<string, number>, hands: Record<string, number[]>}} angles: node rotations by part name (apply with `setFigure`); flags/miss by limb
 * @example const rig = {hipY: 0.4, hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, thigh: 0.2, grip: [0, -0.17, 0], sole: [0, -0.2, 0]}; poseFigure(rig, {arms: {L: {rot: [0, 0, 0], flex: 0}, R: {rot: [0, 0, 0], flex: 0}}}).angles.legL // [0, 0, 0]
 */
export function poseFigure(rig, {lean = 0, turn = 0, drop = 0, head = [0, 0], feet = null, arms}) {
  const body = [-lean, turn, 0], angles = {body, head: [-head[0], head[1], 0]}, flags = {}, miss = {}, hands = {};
  for (const side of ["L", "R"]) {
    const a = arms[side], hip = rig.hip[side], foot = feet?.[side] ?? [hip[0], hip[2]];
    const leg = solveLeg(rig, side, {target: [foot[0], foot[2] ?? 0, foot[1]], drop});
    angles[`leg${side}`] = leg.rot; angles[`shin${side}`] = [-leg.flex, 0, 0]; flags[`leg${side}`] = leg.flags; miss[`leg${side}`] = leg.miss;
    const arm = a.at ? solveArm(rig, side, {target: a.at, body, drop, tip: a.tip}) : {rot: a.rot, flex: a.flex, flags: [], miss: 0};
    angles[`arm${side}`] = arm.rot; angles[`fore${side}`] = [arm.flex, 0, 0]; flags[`arm${side}`] = arm.flags; miss[`arm${side}`] = arm.miss;
    if (a.at) hands[side] = a.at;
  }
  return {angles, drop, flags, miss, hands};
}

/**
 * Command. Writes a `poseFigure` result onto a model's parts (rotations of every part the model has, and the hips' drop through `sinkTo`).
 * @param {Record<string, object>} P - model parts @param {ReturnType<typeof poseFigure>} fig @param {(P: object, drop: number) => void} sinkTo - poses.js sinkTo
 */
export function setFigure(P, fig, sinkTo) {
  for (const [name, r] of Object.entries(fig.angles)) if (P[name]) P[name].rotation.set(...r);
  sinkTo(P, fig.drop);
  settleJoints(P);
}

/** Iterations of the bisection in `bendToReach`: the stance is found to 2^-BISECTIONS of its range (well under the grip tolerance). */
const BISECTIONS = 40, SCANS = 100; // SCANS: stances tried before bisecting

/**
 * Pure function. The least bend (one number s in 0..1: the first half leans over to MAX_LEAN, the second half then crouches to MAX_DROP) with which every listed hand can reach its point, by bisection, so it is continuous when the
 * points move smoothly (no stepping).
 *
 * @param {object} rig @param {Record<string, number[]>} targets - hand side -> point in the root frame; turn: torso yaw (radians) the body is already turned by
 * @returns {{lean: number, drop: number, ok: boolean}} ok false: not even the most bent stance reaches (lean and drop are then the most bent one: a reported failure, not a pose to trust)
 * @example const rig = {hipY: 0.4, hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, grip: [0, -0.17, 0]}; bendToReach(rig, {R: [0.32, 0.15, -0.3]}).lean > 0 // true (a low point: lean over)
 */
export function bendToReach(rig, targets, turn = 0) {
  const stance = s => ({lean: Math.min(2 * s, 1) * MAX_LEAN, drop: Math.max(0, 2 * s - 1) * MAX_DROP}); // lean over first (first half of s), crouch only when leaning is used up
  const reaches = s => Object.entries(targets).every(([side, at]) => solveArm(rig, side, {target: at, body: [-stance(s).lean, turn, 0], drop: stance(s).drop}).ok);
  if (reaches(0)) return {...stance(0), ok: true};
  // reach is not monotone in s (a crouch can take the shoulder away from a high point), so scan for the first stance that reaches, then bisect between it and the one before
  let lo = 0, hi = null;
  for (let i = 1; i <= SCANS && hi === null; i++) { if (reaches(i / SCANS)) hi = i / SCANS; else lo = i / SCANS; }
  if (hi === null) return {...stance(1), ok: false};
  for (let i = 0; i < BISECTIONS; i++) { const mid = (lo + hi) / 2; if (reaches(mid)) hi = mid; else lo = mid; }
  return {...stance(hi), ok: true};
}

/** Objects that can be taken, carried and put down: grips in the object's own frame (blocks), per hold. Invented sizes, not approved by owner. */
/** Radians a hand-carried tool is tilted forward so its head clears the ground and the body. Not approved by owner. */
const TOOL_CARRY_TILT = 0.9;
export const THINGS = {
  log: {grips: {two_hands: {L: [-0.25, 0, 0], R: [0.25, 0, 0]}, shoulder: {R: [0.3, -0.12, 0]}}, half: [0.4, 0.14, 0.14]},
  sheaf: {grips: {two_hands: {L: [-0.25, 0, 0], R: [0.25, 0, 0]}}, half: [0.4, 0.14, 0.14]}, // a bound sheaf of stalks, as long and thick as a log, carried in both arms
  plank: {grips: {two_hands: {L: [-0.22, 0, 0], R: [0.22, 0, 0]}, shoulder: {R: [0.3, -0.05, 0]}}, half: [0.5, 0.03, 0.1]},
  block: {grips: {two_hands: {L: [-0.2, 0, 0], R: [0.2, 0, 0]}}, half: [0.25, 0.25, 0.25]},
  sack: {grips: {two_hands: {L: [-0.2, 0, 0], R: [0.2, 0, 0]}, shoulder: {R: [0.1, -0.1, 0]}}, half: [0.2, 0.25, 0.15]},
  tool: {grips: {one_hand: {R: [0, 0, 0]}, back: {}}, half: [0.05, 0.3, 0.05], holdRot: {one_hand: [TOOL_CARRY_TILT, 0, 0]}}, // carried with the head forward and down (hanging straight, an axe head is at the ground)
  basket: {grips: {two_hands: {L: [-0.2, 0, 0], R: [0.2, 0, 0]}, back: {}}, half: [0.2, 0.25, 0.15]}, // the miner's rubble basket: in both arms, or on the back on its strap with the hands free
  get basket_full() { return this.basket; }, // the same basket with rubble in it (rigthings.js BASKET_FULL_BOXES)
  scythe: {grips: {one_hand: {R: [0, 0, 0]}}, half: [0.4, 0.5, 0.05], holdRot: {one_hand: [Math.PI, 0, 0]}}, // carried pole up (the blade is 1 block below the hand otherwise: it would be in the ground)
};

/**
 * Pure function. Where an object is held, in the root frame, for a stance: the frame, and the hands' grip points on it.
 * one_hand: the right hand at the belly, the object hanging from it; two_hands: in front of the belly, the hands on its two ends; shoulder: along the right shoulder, the right hand steadying it.
 *
 * @param {object} rig @param {string} thing - THINGS key @param {"one_hand"|"two_hands"|"shoulder"} hold @param {{lean?: number, drop?: number}} [stance]
 * @returns {{frame: {pos: number[], rot: number[]}, grips: Record<string, number[]>}} grips: side -> point in the root frame
 * @example holdFrame({hipY: 0.4, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}}, "log", "two_hands").frame.pos // [0, 0.55, -0.3]
 */
export function holdFrame(rig, thing, hold, {drop = 0} = {}) {
  const g = THINGS[thing].grips[hold], sh = shoulderAt(rig, "R", [0, 0, 0], drop);
  if (hold === "back") return {frame: {pos: [0, sh[1] - BACK_BELOW, BACK_BEHIND], rot: THINGS[thing].holdRot?.back ?? [0, 0, 0]}, grips: {}}; // on the strap: against the back, below the shoulders, no hand on it
  const rot = THINGS[thing].holdRot?.[hold] ?? (hold === "shoulder" ? [0, Math.PI / 2, 0] : [0, 0, 0]);
  const lead = hold === "two_hands" ? [0, 0, 0] : Object.values(g)[0]; // two hands: the frame is centred between the hands; else it is placed so the right hand is on its grip
  const build = (below, ahead) => {
    const hand = [hold === "two_hands" ? 0 : sh[0], sh[1] - below, -ahead], frame = {pos: sub(hand, apply(eulerMatrix(rot), lead)), rot};
    return {frame, grips: Object.fromEntries(Object.entries(g).map(([s, p]) => [s, atFrame(frame, p)]))};
  };
  const reachable = h => Object.entries(h.grips).every(([s, at]) => solveArm(rig, s, {target: at, drop}).ok);
  for (const [below, ahead] of HOLD_SPOTS) { const h = build(below, ahead); if (reachable(h)) return h; }
  throw new Error(`holdFrame: no hold of a ${thing} (${hold}) is within reach of this body`);
}
/** Blocks below the shoulder and behind the person (root frame +z) that a thing worn on the back hangs. Not approved by owner. */
const BACK_BELOW = 0.2, BACK_BEHIND = 0.22;
/** Where the hand(s) hold a load, tried in order: [blocks below the shoulder, blocks ahead of it]; the first that every hand reaches wins (a bigger body holds it further out). Not approved by owner. */
const HOLD_SPOTS = [[0.25, 0.12], [0.22, 0.08], [0.2, 0.04], [0.18, 0.02], [0.15, 0]];

/** The stance of a standing person with the arms hanging: the start and end of a take and a put. */
const HANG = {L: {rot: [0.1, 0, -0.05], flex: 0.2}, R: {rot: [0.1, 0, 0.05], flex: 0.2}};

/**
 * Pure function. The whole figure while taking an object from its place and lifting it into a hold. The hand(s) go to the grips of the object where it lies (reaching down or across as far as
 * needed: `bendToReach`), close on it at `close` seconds (`attached` turns true: move the mesh from its place to the figure on that frame), and lift it to the hold over `lift` seconds.
 *
 * @param {object} rig @param {{thing: string, hold: string, place: {pos: number[], rot: number[]}, close: number, lift: number, feet?: object}} spec - place: the object's frame where it lies (root frame)
 * @param {number} t - seconds into the take
 * @returns {{fig: ReturnType<typeof poseFigure>, frame: {pos: number[], rot: number[]}, attached: boolean, ok: boolean}} ok false: the object is out of reach from this stance (stand closer)
 * @example (() => { const rig = {hipY: 0.4, hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, thigh: 0.2, grip: [0, -0.17, 0], sole: [0, -0.2, 0]}; return takeAt(rig, {thing: "block", hold: "two_hands", place: {pos: [0, 0.25, -0.35], rot: [0, 0, 0]}, close: 1, lift: 1}, 0).attached; })() // false
 */
export function takeAt(rig, spec, t) {
  const {thing, hold, place, close, lift, feet = null} = spec, grips = THINGS[thing].grips[hold], sides = Object.keys(grips);
  const atPlace = Object.fromEntries(sides.map(s => [s, atFrame(place, grips[s])])), held = holdFrame(rig, thing, hold);
  let frame, hands;
  if (t < close) {
    const k = ease01(t / close);
    frame = place;
    hands = Object.fromEntries(sides.map(s => [s, mix(restHand(rig, s), atPlace[s], k)]));
  } else {
    frame = mixFrame(place, held.frame, ease01((t - close) / lift));
    hands = Object.fromEntries(sides.map(s => [s, atFrame(frame, grips[s])]));
  }
  const made = stanceFigure(rig, hands, feet);
  return {fig: made.fig, frame, attached: t >= close, ok: made.frameOk && bendToReach(rig, atPlace).ok};
}

/**
 * Pure function. The whole figure while carrying an object to a place and putting it down: the object goes from the hold to `place` over `open` seconds (the figure bends to reach the spot), the
 * hand(s) open at `open` (`attached` turns false: move the mesh from the figure to its place on that frame), then the arms come back to hang over `retreat` seconds. Same results as `takeAt`.
 * @param {object} rig @param {{thing: string, hold: string, place: {pos: number[], rot: number[]}, open: number, retreat: number, feet?: object}} spec @param {number} t
 * @returns {{fig: ReturnType<typeof poseFigure>, frame: {pos: number[], rot: number[]}, attached: boolean, ok: boolean}}
 */
export function putAt(rig, spec, t) {
  const {thing, hold, place, open, retreat, feet = null} = spec, grips = THINGS[thing].grips[hold], sides = Object.keys(grips);
  const atPlace = Object.fromEntries(sides.map(s => [s, atFrame(place, grips[s])])), held = holdFrame(rig, thing, hold), ok = bendToReach(rig, atPlace).ok;
  if (t < open) {
    const frame = mixFrame(held.frame, place, ease01(t / open));
    const made = stanceFigure(rig, Object.fromEntries(sides.map(s => [s, atFrame(frame, grips[s])])), feet);
    return {fig: made.fig, frame, attached: true, ok: ok && made.frameOk};
  }
  const k = ease01((t - open) / retreat);
  const made = stanceFigure(rig, Object.fromEntries(sides.map(s => [s, mix(atPlace[s], restHand(rig, s), k)])), feet);
  return {fig: made.fig, frame: place, attached: false, ok: ok && made.frameOk};
}

/** Pure function. Where a hand hangs at rest: the grip point of an arm hanging down from its shoulder, a little ahead (root frame). */
function restHand(rig, side) {
  const shoulder = add([0, rig.hipY, 0], rig.shoulder[side]);
  return add(shoulder, [0, -(rig.upper + Math.abs(rig.grip[1]) * 0.8), -0.1]);
}

/** Pure function. A figure with the given hands on points (the other hand hanging) in the least bent stance that reaches them (bendToReach). @returns {{fig: object, frameOk: boolean}} frameOk false: some hand is out of reach in every stance */
export function stanceFigure(rig, hands, feet, turn = 0) {
  const arms = {L: HANG.L, R: HANG.R};
  for (const [s, at] of Object.entries(hands)) arms[s] = {at};
  const {lean, drop, ok} = bendToReach(rig, hands, turn);
  return {fig: poseFigure(rig, {lean, drop, turn, feet, arms}), frameOk: ok};
}

/** Pure function. The most any hand is off its grip in a result of `takeAt`/`putAt`, given the grips it should be on (blocks); the tests check this against GRIP_TOLERANCE. */
export function gripMiss(fig) { return Math.max(0, ...Object.values(fig.miss)); }
export {length, sub, scale};
