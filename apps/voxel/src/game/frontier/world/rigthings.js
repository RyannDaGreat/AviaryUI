/**
 * The THINGS of the live rig acts and the PLACES they are kept at: what a tool, a log or a load looks like (boxes, in the thing's own frame, as rigacts.js TOOLS), where a tool hangs while nobody
 * has it (a rack by the workshop door), where a thing lies on the ground, and how a pile of logs is laid. Pure data and geometry; the meshes are made by rigstage.js.
 *
 * Every thing is somewhere in the world at all times (the owner's rule): kept at a place, in a hand, or at the place it was put down. When townplan1's places.js lands (the tool post of a workshop, painted),
 * `rackOf` is to read its tool place instead of working one out from the door; the formula here is the same one (the cell three along the frontage from the door).
 * Every size, spacing and count below not taken from the game is invented and not approved by the owner.
 *
 * Glossary: rack = the rail by a workshop's door that the tools of its workers hang from; peg = where one tool hangs (its grip point is there); stand = where a person stands to take or put a tool;
 * grip = the origin of a tool's frame (the hand's place on it); course = one layer of a pile of logs.
 */
import {TOOLS} from "./rigacts.js";
import {doorOf} from "./paint.js";
import {apply, eulerMatrix} from "../../people/limbs.js";

/** A log cut from a trunk, as a thing: 0.8 long on x, 0.28 thick (the activities.js log prop; THINGS.log in handwork.js is the same size), bark and two paler ends. */
export const LOG_BOXES = [{size: [0.8, 0.28, 0.28], at: [0, 0, 0], hex: "#7a5028"}, {size: [0.04, 0.22, 0.22], at: [0.41, 0, 0], hex: "#d8b078"}, {size: [0.04, 0.22, 0.22], at: [-0.41, 0, 0], hex: "#d8b078"}];
/** Length and thickness (blocks) of a log, from LOG_BOXES: what a pile is laid out in. */
export const LOG_LENGTH = 0.8, LOG_THICK = 0.28;

/** A bound sheaf of wheat lying on its side, as long and as thick as a log (so a rick of sheaves is laid out like a rick of logs): the stalks, the ears at one end, the binding. */
export const SHEAF_BOXES = [{size: [0.8, 0.28, 0.28], at: [0, 0, 0], hex: "#d4a017"}, {size: [0.12, 0.3, 0.3], at: [0.34, 0, 0], hex: "#ffe066"}, {size: [0.05, 0.31, 0.31], at: [-0.05, 0, 0], hex: "#6b3e1a"}];

/** A rubble basket 0.4 wide, 0.5 tall, 0.3 deep (handwork.js THINGS.basket half-sizes): wicker floor and four walls, a leather strap over the rim that goes over the shoulders when it is worn. Colours and shape not approved by owner. */
export const BASKET_BOXES = [{size: [0.4, 0.04, 0.3], at: [0, -0.23, 0], hex: "#8a6a3a"}, {size: [0.4, 0.5, 0.03], at: [0, 0, 0.135], hex: "#b8945a"}, {size: [0.4, 0.5, 0.03], at: [0, 0, -0.135], hex: "#b8945a"},
  {size: [0.03, 0.5, 0.3], at: [0.185, 0, 0], hex: "#a8844a"}, {size: [0.03, 0.5, 0.3], at: [-0.185, 0, 0], hex: "#a8844a"}, {size: [0.04, 0.04, 0.34], at: [0.12, 0.25, 0], hex: "#4a3020"}, {size: [0.04, 0.04, 0.34], at: [-0.12, 0.25, 0], hex: "#4a3020"}];
/** The same basket full to the brim of broken stone (the heap's grey is the pit's rubble). */
export const BASKET_FULL_BOXES = [...BASKET_BOXES, {size: [0.34, 0.14, 0.24], at: [0, 0.2, 0], hex: "#8a8a8a"}, {size: [0.2, 0.1, 0.14], at: [0.03, 0.3, 0], hex: "#9a9a9a"}];

/** The boxes of each thing the live acts handle, by name. Tools come from rigacts.js TOOLS (so the head that touches the work is the head that is drawn). */
/** One piece of the yard's heap of broken rock (mineplans.js heapSlot): a quarter-block stone, grey for stone and rusty for ore. */
export const HEAP_PIECE_BOXES = {stone: [{size: [0.25, 0.25, 0.25], at: [0, 0, 0], hex: "#8a8a8a"}], ore: [{size: [0.25, 0.25, 0.25], at: [0, 0, 0], hex: "#a8705a"}]};

export const MODELS = {log: LOG_BOXES, sheaf: SHEAF_BOXES, basket: BASKET_BOXES, basket_full: BASKET_FULL_BOXES, heap_stone: HEAP_PIECE_BOXES.stone, heap_ore: HEAP_PIECE_BOXES.ore,...Object.fromEntries(Object.entries(TOOLS).map(([name, t]) => [name, t.boxes]))};

/** Pure function. The 8 corners of every box of a model after the thing's rotation (a box may be turned itself: `rot`), in the thing's frame turned by `rot`. */
function cornersOf(boxes, rot) {
  const M = eulerMatrix(rot), out = [];
  for (const b of boxes) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const local = apply(eulerMatrix(b.rot ?? [0, 0, 0]), [sx * b.size[0] / 2, sy * b.size[1] / 2, sz * b.size[2] / 2]);
    out.push(apply(M, [b.at[0] + local[0], b.at[1] + local[1], b.at[2] + local[2]]));
  }
  return out;
}

/**
 * Pure function. How high above the ground a thing's frame origin must be so that the thing lies ON the ground (its lowest point exactly on it) for a rotation.
 *
 * @param {Array<{size: number[], at: number[], rot?: number[]}>} boxes @param {number[]} rot - node rotation [rx, ry, rz]
 * @returns {number} blocks
 * @example restHeight([{size: [0.8, 0.28, 0.28], at: [0, 0, 0]}], [0, 0, 0]) // 0.14
 */
export const restHeight = (boxes, rot) => -Math.min(...cornersOf(boxes, rot).map(p => p[1]));

/**
 * Pure function. A place on the ground for a thing: the thing lying with its lowest point on the ground, turned `yaw` about the vertical and tilted `roll` about its own z (a tool lies with roll PI / 2:
 * its handle then points along the ground).
 *
 * @param {string} thing - MODELS key @param {number[]} at - [x, z] on the ground @param {number} ground - ground height (y of the surface) @param {number} yaw @param {number} [roll]
 * @returns {{pos: number[], rot: number[]}} world place (people handwork.js frames)
 * @example lyingAt("log", [2.5, 3.5], 41, 0).pos // [2.5, 41.14, 3.5]
 */
export function lyingAt(thing, at, ground, yaw, roll = 0) {
  const rot = [0, yaw, roll];
  return {pos: [at[0], ground + restHeight(MODELS[thing], rot), at[1]], rot};
}

/** Cells along the frontage from the door where the first tool rack stands (negative: the side away from the yard stack, which is two cells the other way: paint.js yardCell). The same as places.js TOOL_SIDE. */
export const RACK_SIDE = -3;
/** Blocks above the ground that a tool's grip hangs at (a hand reaches it without bending: the shoulder is 0.8 up), and how far the rail stands out from the wall. Not approved by owner. */
export const PEG_HEIGHT = 0.8, RAIL_OUT = 0.3;
/** The four pegs of one rack cell as [along the frontage, out from the wall] offsets from the middle of the cell; the next four pegs are on the next cell along. Not approved by owner. */
const PEGS = [[-0.22, 0], [0.22, 0], [-0.22, 0.3], [0.22, 0.3]];
/** Pegs on one rack cell: a rack hangs this many tools before the next cell along starts. */
export const PEGS_PER_CELL = PEGS.length;
/** Blocks in front of a peg the person stands at to take or hang a tool: the hand reaches 0.34 and the body is 0.5 deep, so the person stands this far from the peg (the body leans in). */
const STAND_OFF = 0.25, SHOULDER_X = 0.32;
/** Unit vectors, by the side of the lot the door is on, of the direction OUT of the lot and ALONG the frontage. */
const OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};

/**
 * Pure function. The frontage of a lot: the side its door is on and the doorstep cell (just outside the door). A place on a frontage is worked out from these two only, so a grove's landing (landing.js) has one too.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @returns {{face: string, door: number[]}} door = [x, z] of the doorstep cell
 * @example frontageOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}) // {face: "s", door: [3, 7]}
 */
export const frontageOf = lot => ({face: lot.face, door: doorOf(lot).out});

/**
 * Pure function. Where worker number `slot` keeps their tool on a frontage: the peg (the tool's grip point hangs there, world), the cell the rack's rail is on, the spot to stand to take it, and
 * the way the person faces there (yaw; 0 faces -z). The rack is on the doorstep row, three cells along the frontage from the door.
 *
 * @param {{face: string, door: number[]}} frontage @param {number} slot - 0, 1, 2... the worker's turn @param {number} ground - y of the surface the rack stands on
 * @returns {{peg: number[], stand: number[], yaw: number, cell: number[], rail: {pos: number[], yaw: number}}} peg [x, y, z]; stand [x, z]; cell [x, z] of the rack cell
 * @example rackOf({face: "s", door: [13, 17]}, 0, 41).peg // [10.28, 41.8, 17.2] (door cell 13, three along: x 10)
 */
export function rackOf(frontage, slot, ground) {
  const out = OUT[frontage.face], along = ALONG[frontage.face], door = frontage.door;
  const cellsOver = Math.floor(slot / PEGS.length), [a, o] = PEGS[slot % PEGS.length], cell = [door[0] + along[0] * (RACK_SIDE - cellsOver), door[1] + along[1] * (RACK_SIDE - cellsOver)];
  const wall = [cell[0] + 0.5 - out[0] * (0.5 - RAIL_OUT + 0.2), cell[1] + 0.5 - out[1] * (0.5 - RAIL_OUT + 0.2)]; // the rail stands about its own thickness off the wall's face
  const peg = [wall[0] + along[0] * a + out[0] * o, ground + PEG_HEIGHT, wall[1] + along[1] * a + out[1] * o];
  const yaw = Math.atan2(out[0], out[1]), right = [Math.cos(yaw), -Math.sin(yaw)]; // the person's right: the tool is taken with the right hand, so the right shoulder is over the peg
  const stand = [peg[0] + out[0] * STAND_OFF - right[0] * SHOULDER_X, peg[2] + out[1] * STAND_OFF - right[1] * SHOULDER_X];
  return {peg, stand, yaw, cell, rail: {pos: [wall[0], ground, wall[1]], yaw}};
}

/**
 * Pure function. The rack (its first peg) that a person standing at a given place and facing a given way takes from: for a place where the frontage is not along a grid axis (a shore). The peg is where `rackOf`
 * would put it for that stand: a little ahead of the person and over the right shoulder, the rail behind it.
 *
 * @param {number[]} stand - [x, z] @param {number} yaw - the way the person faces (0 faces -z) @param {number} ground - y of the surface the rack stands on
 * @returns {{peg: number[], stand: number[], yaw: number, rail: {pos: number[], yaw: number}}} as rackOf (without `cell`)
 * @example rackFrom([10.5, 20.5], 0, 41).peg // [10.82, 41.8, 20.25] (facing -z: 0.25 ahead, 0.32 to the right)
 */
export function rackFrom(stand, yaw, ground) {
  const ahead = [-Math.sin(yaw), -Math.cos(yaw)], right = [Math.cos(yaw), -Math.sin(yaw)], along = PEGS[0][0];
  const peg = [stand[0] + ahead[0] * STAND_OFF + right[0] * SHOULDER_X, ground + PEG_HEIGHT, stand[1] + ahead[1] * STAND_OFF + right[1] * SHOULDER_X];
  return {peg, stand, yaw, rail: {pos: [peg[0] - right[0] * along, ground, peg[2] - right[1] * along], yaw}};
}

/**
 * The boxes of the rail of one rack cell (two beams, one against the wall and one in front, on four posts: the tools hang from the beams by their grips), in a frame whose origin is the rail's
 * middle at the ground, x along the frontage and +z out from the wall; the stage turns it by the rack's `rail.yaw`.
 * @type {Array<{size: number[], at: number[], hex: string}>}
 */
export const RAIL_BOXES = [
  ...[0, RAIL_OUT].map(z => ({size: [1, 0.06, 0.08], at: [0, PEG_HEIGHT + 0.03, z], hex: "#6a4a2a"})),
  ...[-0.46, 0.46].flatMap(x => [0, RAIL_OUT].map(z => ({size: [0.08, PEG_HEIGHT + 0.06, 0.08], at: [x, (PEG_HEIGHT + 0.06) / 2, z], hex: "#5a3a20"}))),
];


/** The rack rail is a model too (drawn by the stage like a tool). */
MODELS.rail = RAIL_BOXES;
