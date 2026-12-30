/**
 * The body and the dish of a person at each moment of a meal (script.js phases): the whole figure by the rig's solver (people/handwork.js, seatpose.js), how high the body is raised on its seat, where the dish is
 * (on the counter, in the hand, on the table), how much of it is left, and the moment of each bite. Everything is a pure function of the phase, the seconds into it, the figure's place and the house's site,
 * so it reads the same at any speed. A dish is never part of the body: while the hand holds it, its place is the hand's grip point; before and after, it sits on a surface. Numbers invented, not approved by owner.
 *
 * Glossary: root frame = x to the figure's right, y up (0 = the soles at the body's own height), -z in front (people/limbs.js); world frame = blocks, y above the floor block (0 = floor top);
 * attached = the hand holds the dish (its mesh is drawn at the hand); portion = share of the food left, 1 full to 0 an empty plate; bite = hand to the dish, up to the mouth, chewing.
 */
import {poseFigure, setFigure, holdFrame, takeAt, putAt, THINGS, atFrame, mix, ease01} from "../../../people/handwork.js";
import {sinkTo} from "../../../occupations/poses.js";
import {sitLift, sitDrop, sitFigure, mouthPoint, SEAT_SHIFT} from "./seatpose.js";
import {TABLE_SURFACE, DRAWER_HEIGHT} from "./homesite.js";
import {MEAL_S} from "./script.js";

/** The dish is held in the right hand: the hand under its rim on the side towards the body, blocks [x, y, z] from the dish's base centre in the root frame (+z towards the body). Half sizes: the plate is about 0.4 wide. */
THINGS.dish = {grips: {one_hand: {R: [0, -0.02, 0.12]}}, half: [0.2, 0.05, 0.2]};
/** Blocks the table dish is drawn smaller than its model (a 0.44 wide plate would hang over a table's edge), and the height of the food above the plate's base (the hand dips to it for a bite). */
export const TABLE_DISH_SCALE = 0.7, FOOD_HEIGHT = 0.1;
/** Fractions of one bite (MEAL_S.bite): the hand reaches the food, grabs (the portion drops), is at the mouth (the sound), and the share of the bite spent chewing. */
export const BITE = {grab: 0.35, mouth: 0.7};
/** Volume of every bite of a resident (the table meal and the bite from the hand: one number so the town is as quiet as the owner asked). Not approved by owner. */
export const BITE_VOLUME = 0.4;
/** Seconds the hand takes from the dish to the counter on a take, and the hand's release / retreat times for a put (take close, lift; put open, retreat). */
export const TAKE = {close: 0.8, lift: 0.6}, PUT = {open: 0.9, retreat: 0.5};
/** Seconds into the set-down at which the dish touches the table (the hand lets go): the sound of it. */
export const SET_DOWN_AT = PUT.open;
/** Share of the sit-down spent rising onto the seat before sliding in (script.js sit_down moves from 0.35 on). */
const RISE = 0.35;
/** Resting left hand in the lap: where the hand hangs at rest while the right works. */
const HANG_L = {rot: [0.1, 0, -0.05], flex: 0.2};

/** Pure function. A world point [x, y, z] in a figure's root frame. @param {number[]} p @param {{x: number, z: number, yaw: number, lift: number, scale: number}} b @returns {number[]} @example toRoot([0, 1, -1], {x: 0, z: 0, yaw: 0, lift: 0, scale: 1}) // [0, 1, 1] */
export function toRoot(p, b) {
  const dx = p[0] - b.x, dz = p[2] - b.z, fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = -fz, rz = fx;
  return [(dx * rx + dz * rz) / b.scale, (p[1] - b.lift) / b.scale, -(dx * fx + dz * fz) / b.scale];
}

/** Pure function. A root-frame point in the world. @param {number[]} p @param {{x: number, z: number, yaw: number, lift: number, scale: number}} b @returns {number[]} @example toWorld([0, 1, 1], {x: 0, z: 0, yaw: 0, lift: 0, scale: 1}) // [0, 1, -1] */
export function toWorld(p, b) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = -fz, rz = fx, s = b.scale;
  return [b.x + (p[0] * rx - p[2] * fx) * s, p[1] * s + b.lift, b.z + (p[0] * rz - p[2] * fz) * s];
}

/**
 * Pure function. The portion of the food left `t` seconds into the meal's eating.
 * @param {number} t @param {number} bites @returns {number} 1 (full) to 0 (an empty plate)
 * @example portionAt(0, 4) // 1
 * @example portionAt(2.4 * 2 + 0.5, 4) // 0.5 (two bites grabbed, the third not yet: grab is at 0.35 of a bite)
 * @example portionAt(2.4 * 4, 4) // 0
 */
export const portionAt = (t, bites) => 1 - Math.min(bites, Math.max(0, Math.floor((t - BITE.grab * MEAL_S.bite) / MEAL_S.bite) + 1)) / bites;

/**
 * Pure function. Whether a bite's mouth contact falls between two moments of the eating (seconds): the sound of one bite.
 * @param {number} t0 @param {number} t1 - later than t0 @param {number} bites @returns {boolean}
 * @example biteBetween(1.6, 1.8, 4) // true (0.7 of the first bite is 1.68 s)
 * @example biteBetween(0, 1, 4) // false
 */
export function biteBetween(t0, t1, bites) {
  for (let i = 0; i < bites; i++) { const at = (i + BITE.mouth) * MEAL_S.bite; if (t0 < at && at <= t1) return true; }
  return false;
}

/** Pure function. The hand's point during a bite at `k` (0..1 of the bite): from the food up to the mouth and holding there. @param {number[]} food @param {number[]} mouth @param {number} k @returns {number[]} */
export const bitePoint = (food, mouth, k) => (k < BITE.grab ? mix(mouth, food, ease01(k / BITE.grab)) : k < BITE.mouth ? mix(food, mouth, ease01((k - BITE.grab) / (BITE.mouth - BITE.grab))) : mouth);

/**
 * Pure function. The pose of the figure and where the dish is for one moment of a meal.
 *
 * @param {object} rig - rigOfParts (model.rig)
 * @param {{phase: string, seat: number, bites?: number}} meal - the step's meal record (script.js) @param {number} t - seconds into the step @param {number} dur - the step's length
 * @param {{x: number, z: number, yaw: number, scale: number}} body - where the figure stands (feet on the floor, lift not included) and which way it faces
 * @param {{seats: object[], larder: {drawer: number[], top: number}}} site - homeSite result @param {number} seatTop - blocks above the floor block of the seat the person sits on
 * @returns {{fig: object|null, armsOnly: boolean, lift: number, dish: {at: number[], portion: number, attached: boolean, scale: number}, flags: string[]}}
 *   fig: handwork poseFigure result (null: the phase has no figure of its own, stir); armsOnly: the walk animation keeps the legs and body (carrying while walking); lift: blocks the body is raised; dish.at: world point of the dish's base centre; flags: out-of-reach reports
 * @example (() => { const rig = {hipY: 0.4, hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, thigh: 0.2, grip: [0, -0.17, 0], sole: [0, -0.2, 0], bodyBox: [0.5, 0.45, 0.32]}; return mealPose(rig, {phase: "eat", seat: 0, slot: 0, bites: 4}, 0, 9.6, {x: 0, z: 0, yaw: 0, scale: 1}, {seats: [{stand: [0, 0], face: [0, -1], dish: [0, -0.4], top: 0.6875}], larder: {drawer: [0, -3]}}, 0.6875).lift.toFixed(2); })() // "0.60"
 */
export function mealPose(rig, meal, t, dur, body, site, seatTop) {
  const S = site.seats[meal.seat], phase = meal.phase, flags = [];
  const L = sitLift(rig, seatTop, body.scale), seated = {...body, lift: L}, here = {...body, lift: 0};
  const tableAt = [S.dish[0], TABLE_SURFACE, S.dish[1]], slotAt = [site.larder.drawer[0], DRAWER_HEIGHT, site.larder.drawer[1]], grip = THINGS.dish.grips.one_hand.R;
  const heldAt = drop => holdFrame(rig, "dish", "one_hand", {drop}).frame; // where the dish rides in the right hand, root frame, for hips sunk by `drop`
  const dishOf = (at, portion, attached, scale = 1, visible = true) => ({at, portion, attached, scale, visible});
  const heldDish = (frame, b, portion) => dishOf(toWorld(frame.pos, b), portion, true);
  const result = (fig, lift, dish, armsOnly = false) => ({fig, armsOnly, lift, dish, flags});
  const seatedFig = (hand, what) => { const s = sitFigure(rig, {hand}); if (!s.ok) flags.push(what + "_out_of_reach"); return s.fig; };
  const sinking = k => { // standing to seated (k 0..1) with the dish in the right hand
    const drop = k * sitDrop(rig), frame = heldAt(drop), feet = k * 0.2;
    return {frame, fig: poseFigure(rig, {drop, feet: {L: [-0.13, -feet], R: [0.13, -feet]}, arms: {L: HANG_L, R: {at: atFrame(frame, grip)}}})};
  };
  switch (phase) {
    case "wait": case "stir": case "leave": return result(null, 0, dishOf(slotAt, phase === "leave" ? 0 : 1, false, 1, false)); // the dishes are kept in the counter: nothing to see until the hand brings one out
    case "take": {
      const r = takeAt(rig, {thing: "dish", hold: "one_hand", place: {pos: toRoot(slotAt, here), rot: [0, 0, 0]}, close: TAKE.close, lift: TAKE.lift}, t);
      if (!r.ok) flags.push("take_out_of_reach");
      return result(r.fig, 0, dishOf(r.attached ? toWorld(r.frame.pos, here) : slotAt, 1, r.attached, 1, r.attached)); // in the counter until the hand has it
    }
    case "carry": case "carry_empty": {
      const frame = heldAt(0);
      return result(poseFigure(rig, {arms: {L: HANG_L, R: {at: atFrame(frame, grip)}}}), 0, heldDish(frame, here, phase === "carry" ? 1 : 0), true);
    }
    case "sit_down": {
      const rise = ease01(Math.min(1, t / (dur * RISE))), slide = ease01(Math.max(0, (t / dur - RISE) / (1 - RISE))), lift = L * rise, s = sinking(slide);
      return result(s.fig, lift, heldDish(s.frame, {...body, lift}, 1));
    }
    case "stand_up": {
      const sink = 1 - ease01(Math.min(1, t / dur / (1 - RISE))), rise = 1 - ease01(Math.max(0, (t / dur - (1 - RISE)) / RISE)), lift = L * rise, s = sinking(sink);
      return result(s.fig, lift, heldDish(s.frame, {...body, lift}, 0));
    }
    case "set_down": {
      const frame = heldAt(sitDrop(rig)), gripHeld = atFrame(frame, grip), gripTable = atFrame({pos: toRoot(tableAt, seated), rot: [0, 0, 0]}, grip);
      const k = ease01(Math.min(1, t / PUT.open)), back = ease01((t - PUT.open) / PUT.retreat), rest = mouthPoint(rig);
      const hand = t < PUT.open ? mix(gripHeld, gripTable, k) : mix(gripTable, rest, back);
      const dish = t < PUT.open ? dishOf(mix(toWorld(frame.pos, seated), tableAt, k), 1, true, mix(1, TABLE_DISH_SCALE, k)) : dishOf(tableAt, 1, false, TABLE_DISH_SCALE);
      return result(seatedFig(hand, "set_down"), L, dish);
    }
    case "eat": {
      const bite = MEAL_S.bite, i = Math.min(meal.bites - 1, Math.floor(t / bite)), k = Math.min(1, (t - i * bite) / bite);
      const food = toRoot([tableAt[0], TABLE_SURFACE + FOOD_HEIGHT, tableAt[2]], seated);
      return result(seatedFig(bitePoint(food, mouthPoint(rig), k), "bite"), L, dishOf(tableAt, portionAt(t, meal.bites), false, TABLE_DISH_SCALE));
    }
    case "linger": return result(seatedFig(null, "linger"), L, dishOf(tableAt, 0, false, TABLE_DISH_SCALE));
    case "pick_up": {
      const frame = heldAt(sitDrop(rig)), gripHeld = atFrame(frame, grip), gripTable = atFrame({pos: toRoot(tableAt, seated), rot: [0, 0, 0]}, grip), close = PUT.open * 0.5;
      const reach = ease01(Math.min(1, t / close)), lifted = ease01(Math.max(0, (t - close) / (dur - close))), attached = t >= close;
      const hand = attached ? mix(gripTable, gripHeld, lifted) : mix(mouthPoint(rig), gripTable, reach);
      const dish = attached ? dishOf(mix(tableAt, toWorld(frame.pos, seated), lifted), 0, true, mix(TABLE_DISH_SCALE, 1, lifted)) : dishOf(tableAt, 0, false, TABLE_DISH_SCALE);
      return result(seatedFig(hand, "pick_up"), L, dish);
    }
    case "put_back": {
      const r = putAt(rig, {thing: "dish", hold: "one_hand", place: {pos: toRoot(slotAt, here), rot: [0, 0, 0]}, open: PUT.open, retreat: PUT.retreat}, t);
      if (!r.ok) flags.push("put_back_out_of_reach");
      return result(r.fig, 0, dishOf(r.attached ? toWorld(r.frame.pos, here) : slotAt, 0, r.attached, 1, r.attached)); // put away in the counter: not seen once the hand lets go
    }
    default: throw new Error(`mealPose: no phase "${phase}"`);
  }
}

export {setFigure, sinkTo, SEAT_SHIFT};
