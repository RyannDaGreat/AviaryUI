/**
 * The body and the pack of a person at each moment of the pack's life (meals/pack.js phases): taking it from the larder, carrying it in the hand, crouching to set it on the ground at work, crouching to
 * take it up, sitting down on the ground with it in the lap, opening it, eating it down bite by bite, wrapping it, standing, putting it in the larder. The whole figure by the rig's solver
 * (people/handwork.js, groundpose.js); where the pack is, whether it is open and how much food is left. Everything is a pure function of the phase, the seconds into it and the figure's place, so it reads the same at
 * any speed. A pack is never part of the body: while the hand holds it its place is the hand's grip point; before and after it lies on a surface (the cupboard, the ground, the lap). Numbers invented, not
 * approved by owner.
 *
 * Glossary: root frame = x to the figure's right, y up (0 = the soles at the body's own height), -z in front (people/limbs.js); world frame = blocks, y above the standing surface (0 = the ground the figure stands
 * on); attached = the hand holds the pack (its mesh is drawn at the hand); lap = the top of the thighs of a person sitting on the ground, where the pack rests while they eat.
 */
import {poseFigure, holdFrame, takeAt, putAt, THINGS, atFrame, mix, mixFrame, ease01} from "../../../people/handwork.js";
import {sitDrop, THIGH_HALF, mouthPoint} from "./seatpose.js";
import {groundFigure, groundLift} from "./groundpose.js";
import {toRoot, toWorld, portionAt, bitePoint, TAKE, PUT} from "./mealpose.js";
import {DRAWER_HEIGHT} from "./homesite.js";
import {MEAL_S} from "./script.js";

/** Blocks above the pack's base where the hand grips it (the handle of the basket, the knot of the cloth): about a hand's reach down for every body of the rig (tests/frontier_pack.mjs). */
export const PACK_GRIP = 0.24;
THINGS.pack = {grips: {one_hand: {R: [0, PACK_GRIP, 0]}}, half: [0.15, 0.13, 0.12]};
/** Where the pack rests in the lap, in the root frame of a person sitting on the ground: `aside` = share of the right shoulder's offset (the right hand reaches it), `ahead` = blocks in front of the belly, `lift` = blocks above the thighs' top, `food` = blocks above the pack the food rests (the hand dips to it for a bite). */
const LAP = {aside: 0.6, ahead: 0.2, lift: 0.02, food: 0.14};
/** The share of the sitting down and the standing up during which the pack moves between the hand and the lap. */
const LAP_SHARE = 0.4;
/** Resting left hand: where it hangs while the right works (standing). */
const HANG_L = {rot: [0.1, 0, -0.05], flex: 0.2};
/** Blocks the hand circles over the pack while it opens and wraps it, and how many times. */
const FUSS = 0.04, FUSS_TURNS = 2, HAND_OVER = 0.08;

/** Pure function. The lap frame (root frame) of a rig sitting on the ground. @param {object} rig @returns {{pos: number[], rot: number[]}} @example lapFrame({hipY: 0.4}).pos[1].toFixed(2) // "0.33" */
export const lapFrame = rig => ({pos: [rig.shoulder.R[0] * LAP.aside, rig.hipY - sitDrop(rig) + THIGH_HALF + LAP.lift, -LAP.ahead], rot: [0, 0, 0]});

/**
 * Pure function. The pose of the figure and where the pack is for one moment of the pack's life.
 *
 * @param {object} rig - rigOfParts (model.rig)
 * @param {{phase: string, slot?: {at: number[], pack: number[], face: number[]}, bites?: number, full?: boolean}} meal - the step's meal record (pack.js) @param {number} t - seconds into the step @param {number} dur - the step's length
 * @param {{x: number, z: number, yaw: number, scale: number}} body - where the figure stands and which way it faces @param {{larder: {drawer: number[]}}|null} site - homeSite result (the larder phases)
 * @returns {{fig: object, armsOnly: boolean, lift: number, pack: {at: number[], open: boolean, portion: number, attached: boolean, visible: boolean}, flags: string[]}}
 *   fig: handwork poseFigure result; armsOnly: the walk animation keeps the legs (carrying while walking); lift: blocks the body is raised (negative sitting on the ground); pack.at: world point of the pack's base centre
 *   (y above the ground the figure stands on); pack.portion: share of the food left; flags: out-of-reach reports
 * @example (() => { const rig = {hipY: 0.4, hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, thigh: 0.2, grip: [0, -0.17, 0], sole: [0, -0.2, 0], bodyBox: [0.5, 0.45, 0.32]}; return packPose(rig, {phase: "sit_ground"}, 0, 1.4, {x: 0, z: 0, yaw: 0, scale: 1}, null).lift; })() // 0
 */
export function packPose(rig, meal, t, dur, body, site) {
  const phase = meal.phase, flags = [], here = {...body, lift: 0}, scale = body.scale, grip = THINGS.pack.grips.one_hand.R;
  const L = groundLift(rig, scale), seatedBody = {...body, lift: L}, held = drop => holdFrame(rig, "pack", "one_hand", {drop}).frame, lap = lapFrame(rig);
  const ground = meal.slot ? [meal.slot.pack[0], 0, meal.slot.pack[1]] : null, drawer = site ? [site.larder.drawer[0], DRAWER_HEIGHT, site.larder.drawer[1]] : null;
  const packOf = (at, portion, attached, open = false, visible = true) => ({at, open, portion, attached, visible});
  const result = (fig, lift, pack, armsOnly = false) => ({fig, armsOnly, lift, pack, flags});
  const carrying = portion => { const f = held(0); return result(poseFigure(rig, {arms: {L: HANG_L, R: {at: atFrame(f, grip)}}}), 0, packOf(toWorld(f.pos, here), portion, true), true); };
  const placing = (kind, place, portion) => { // the hand takes the pack up from `place` (a root-frame point) or sets it down there
    const spec = {thing: "pack", hold: "one_hand", place: {pos: toRoot(place, here), rot: [0, 0, 0]}}, r = kind === "take" ? takeAt(rig, {...spec, ...TAKE}, t) : putAt(rig, {...spec, ...PUT}, t);
    if (!r.ok) flags.push(`${kind}_${phase}_out_of_reach`);
    return result(r.fig, 0, packOf(r.attached ? toWorld(r.frame.pos, here) : place, portion, r.attached, false, r.attached || place !== drawer)); // in the cupboard (not drawn) until the hand has it, and not drawn once the hand has put it back
  };
  const seatedAt = (frame, hand, portion, open) => { const g = groundFigure(rig, {hand, k: 1, scale}); if (!g.ok) flags.push(`${phase}_out_of_reach`); return result(g.fig, g.lift, packOf(toWorld(frame.pos, seatedBody), portion, false, open)); };
  const sinking = (k, portion) => { // standing to seated (k 0..1) with the pack in the right hand, moving to the lap in the last part
    const drop = k * sitDrop(rig), m = ease01((k - (1 - LAP_SHARE)) / LAP_SHARE), frame = mixFrame(held(drop), lap, m), g = groundFigure(rig, {hand: atFrame(frame, grip), k, scale});
    if (!g.ok && k === 1) flags.push(`${phase}_out_of_reach`);
    return result(g.fig, g.lift, packOf(toWorld(frame.pos, {...body, lift: g.lift}), portion, true));
  };
  switch (phase) {
    case "take_pack": return placing("take", drawer, 1);
    case "put_pack_back": return placing("put", drawer, 0);
    case "set_pack": return placing("put", ground, 1);
    case "put_pack": return placing("put", ground, 0);
    case "pick_pack": return placing("take", ground, meal.full ? 1 : 0);
    case "carry_pack": case "leave_pack": case "walk_roof": return carrying(1);
    case "carry_pack_empty": return carrying(0);
    case "sit_ground": return sinking(ease01(t / dur), 1);
    case "stand_ground": return sinking(1 - ease01(t / dur), 0);
    case "open": case "wrap": {
      const k = t / dur, fuss = [FUSS * Math.sin(k * FUSS_TURNS * 2 * Math.PI), FUSS * Math.cos(k * FUSS_TURNS * 2 * Math.PI)], top = atFrame(lap, [fuss[0], HAND_OVER, fuss[1]]);
      return seatedAt(lap, top, phase === "open" ? 1 : 0, phase === "open" ? k > 0.5 : k < 0.5);
    }
    case "eat": {
      const bite = MEAL_S.bite, i = Math.min(meal.bites - 1, Math.floor(t / bite)), k = Math.min(1, (t - i * bite) / bite), food = atFrame(lap, [0, LAP.food, 0]);
      return seatedAt(lap, bitePoint(food, mouthPoint(rig), k), portionAt(t, meal.bites), true);
    }
    case "linger": return seatedAt(lap, null, 0, true);
    default: throw new Error(`packPose: no phase "${phase}"`);
  }
}
