/**
 * The things and swings of the fisher on the rig, registered into the rig layer's tables so that no generic rig file needs an edit for them: how the rod is carried (rigacts.js TOOL_THINGS, people/handwork.js
 * THINGS), what the rod, the fish, the basket, the bobber and the line look like (rigthings.js MODELS), and how the rod is swung (rigswing.js: the cast and the haul). Imported once for its effect
 * (fishplans.js), like shopstyles.js.
 *
 * Glossary: rod = the fishing rod: its handle is the grip (the hand), the shaft runs along -y to the tip; carry = the rod held out ahead with the tip up and forward; cast = rod back over the shoulder, thrown forward,
 * the line leaves the tip at the release; haul = the rod lifted high, the fish clears the water at the top; basket = the wicker basket the catch goes into (a model for each count of fish in it).
 * Every size, angle and colour below not taken from the game is invented and not approved by the owner.
 */
import {TOOL_THINGS} from "./rigacts.js";
import {MODELS} from "./rigthings.js";
import {registerSwing} from "./rigswing.js";
import {THINGS} from "../../people/handwork.js";
import {shoulderAt} from "../../people/limbs.js";
import {BASKET_SLOTS} from "./catchfx.js";

/** Blocks long the rod is from the grip to the tip (the game's rod is 0.95: gear.js; a person of 1.25 blocks holds one of 1.2 out over the water). Not approved by owner. */
export const ROD_LENGTH = 1.2;
/** Where the tip of the rod is, in the rod's own frame (the shaft runs down -y from the grip). */
export const ROD_TIP = [0, -ROD_LENGTH, 0];
/** Radians the rod is turned (about x) in the hand when carried: the tip is then up and forward (the tool frame hangs along -y; a turn of 2.3 puts the tip 0.67 up and 0.75 ahead per block of rod). Not approved by owner. */
export const ROD_CARRY = 2.3;
/** How much bigger than the catch drawn in the lake (catchfx.js) the fish in the hand and the basket are, so that it reads from a few blocks away. Not approved by owner. */
export const FISH_SCALE = 1.2;

TOOL_THINGS.rod = "rod";
THINGS.rod = {grips: {one_hand: {R: [0, 0, 0]}}, half: [0.03, 0.6, 0.03], holdRot: {one_hand: [ROD_CARRY, 0, 0]}};
THINGS.fish = {grips: {two_hands: {L: [-0.17, 0.05, 0], R: [0.17, 0.05, 0]}}, half: [0.2, 0.08, 0.08]}; // a fish is carried across both arms (a hand reaches a thing on the ground only with two hands and from 0.1 above the soles: tests/rig_fish.mjs; the hands are on the back of the fish, 0.05 above its middle)
THINGS.basket = {grips: {two_hands: {L: [-0.25, 0, 0], R: [0.25, 0, 0]}}, half: [0.25, 0.1, 0.18]}; // the hands on the two end walls

/** Pure function. A model's boxes made `k` times as big about the model's origin. @example grown([{size: [1, 1, 1], at: [1, 0, 0], hex: "#fff"}], 2)[0].at // [2, 0, 0] */
export const grown = (boxes, k) => boxes.map(b => ({...b, size: b.size.map(v => v * k), at: b.at.map(v => v * k)}));

/** The rod: a cork handle, a reel, a thin shaft to the tip (red tip so it reads against the sky). */
const ROD = [
  {size: [0.05, 0.26, 0.05], at: [0, -0.08, 0], hex: "#8a5a2a"},
  {size: [0.08, 0.07, 0.06], at: [0.06, -0.14, 0], hex: "#6a6e78"},
  {size: [0.026, ROD_LENGTH - 0.29, 0.026], at: [0, -0.21 - (ROD_LENGTH - 0.29) / 2, 0], hex: "#c8a86a"},
  {size: [0.03, 0.08, 0.03], at: [0, -ROD_LENGTH + 0.04, 0], hex: "#c83a2a"},
];
/** A fish (catchfx.js's boxes: body, belly, tail, eye) lying along x with its head at +x, at FISH_SCALE. */
const FISH = grown([{size: [0.3, 0.1, 0.1], at: [0, 0, 0], hex: "#e8782a"}, {size: [0.24, 0.035, 0.09], at: [0.01, -0.05, 0], hex: "#fff0d0"}, {size: [0.08, 0.15, 0.03], at: [-0.19, 0, 0], hex: "#c8501c"}, {size: [0.035, 0.035, 0.11], at: [0.11, 0.02, 0], hex: "#202830"}], FISH_SCALE);
/** The wicker basket with its origin at the middle of the rim (where the hands hold the end walls): a base and four walls, 0.5 long, 0.36 deep, 0.2 high. */
const BASKET = [{size: [0.5, 0.05, 0.36], at: [0, -0.095, 0], hex: "#8a6a3a"}, {size: [0.5, 0.2, 0.035], at: [0, -0.02, 0.165], hex: "#b8945a"}, {size: [0.5, 0.2, 0.035], at: [0, -0.02, -0.165], hex: "#b8945a"}, {size: [0.035, 0.2, 0.36], at: [0.235, -0.02, 0], hex: "#a8844a"}, {size: [0.035, 0.2, 0.36], at: [-0.235, -0.02, 0], hex: "#a8844a"}];

/**
 * Pure function. Where fish number `i` lies in the basket, in the basket's frame: the fish lie along its length (so a person facing it has a hand at each end), three side by side (the first nearest the person) and a second layer on them, all heads one way (turned the other way the hands would cross).
 * @param {number} i - 0-based @returns {{pos: number[], rot: number[]}}
 * @example basketSlot(0) // {pos: [0, -0.045, 0.11], rot: [0, 0, 0]}
 */
export const basketSlot = i => ({pos: [0, -0.045 + Math.floor(i / 3) * 0.08, (1 - i % 3) * 0.11], rot: [0, 0, 0]});

/** Pure function. The boxes of a basket with `n` fish in it (0..BASKET_SLOTS). @example basketModel(2).length // 5 + 2 * 4 */
export function basketModel(n) {
  const out = [...BASKET];
  for (let i = 0; i < n; i++) {
    const s = basketSlot(i), c = Math.cos(s.rot[1]), d = Math.sin(s.rot[1]);
    for (const b of FISH) out.push({...b, size: [Math.abs(c * b.size[0]) + Math.abs(d * b.size[2]), b.size[1], Math.abs(d * b.size[0]) + Math.abs(c * b.size[2])], at: [s.pos[0] + c * b.at[0] + d * b.at[2], s.pos[1] + b.at[1], s.pos[2] - d * b.at[0] + c * b.at[2]]});
  }
  return out;
}

MODELS.rod = ROD;
MODELS.fish = FISH;
MODELS.bobber = [{size: [0.1, 0.06, 0.1], at: [0, 0.03, 0], hex: "#e83a2a"}, {size: [0.1, 0.05, 0.1], at: [0, -0.025, 0], hex: "#f4f4f4"}];
MODELS.line = [{size: [0.02, 0.02, 1], at: [0, 0, 0], hex: "#f4f4f0"}];
for (let n = 0; n <= BASKET_SLOTS; n++) MODELS["basket_" + n] = basketModel(n);

/** Pure function. The shoulder of the right arm (root frame). @param {object} rig */
const shoulder = rig => shoulderAt(rig, "R", [0, 0, 0], 0);
/** A turn that is the same angle as `-a` going the other way round (so a blend from here to a small positive angle passes through straight up). */
const BACK = a => 2 * Math.PI - a;

// the cast: the rod goes back over the shoulder (tip up and back), is thrown forward and let go (the line leaves the tip), follows through and comes back to the carry
registerSwing("cast", {dur: 1.6, hits: [0.85], keys: rig => {
  const sh = shoulder(rig);
  return [
    {t: 0.45, hand: [sh[0] - 0.02, sh[1] + 0.06, 0.02], rot: [BACK(2.4), 0, 0]},
    {t: 0.85, hand: [sh[0] - 0.04, sh[1] - 0.02, -0.38], rot: [2.0, 0, 0]},
    {t: 1.15, hand: [sh[0] - 0.02, sh[1] - 0.1, -0.34], rot: [2.1, 0, 0]},
  ];
}});

// the haul: the rod is lifted high and a little back; the fish clears the water at the top
registerSwing("haul", {dur: 1.3, hits: [0.5], keys: rig => {
  const sh = shoulder(rig);
  return [
    {t: 0.5, hand: [sh[0] - 0.02, sh[1] + 0.1, -0.12], rot: [3.3, 0, 0]},
    {t: 0.8, hand: [sh[0] - 0.02, sh[1] + 0.1, -0.12], rot: [3.3, 0, 0]},
  ];
}});
