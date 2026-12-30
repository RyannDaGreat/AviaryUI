/**
 * Where a good is delivered: the town's pile of it on the market square (goodsshow.js draws it from the town's stock, one plinth per good: squareSpots, paint.js). The plinth's top is a whole block above the
 * soles, out of a small gnome's reach, so each plinth has a half-block receiving step beside it (paint.js stepOf, a plank slab): a person who brings a piece sets it down on the step, and at the next thing they take
 * the pile has it (rigplan.js put with `consumed`; the pile already shows it: what is shown is the sim's stock). The same helper serves every trade that brings its good to the square (the farmers' sheaves now; the
 * logs, the rock and the ore later). Where the sim has built a granary the grain would be delivered there instead: not done yet, the square's pile is the place.
 *
 * Glossary: plinth = the one block the pile of a good stands on; step = the half-block slab beside it that pieces are set down on; delivery = the step of the plan that sets a piece on the receiving step; stand = where the feet are for it.
 * Every distance below not taken from the game is invented and not approved by the owner.
 */
import {squareSpots, levelOf, stepOf} from "./paint.js";
import {faceYaw} from "./woodplans.js";
import {lyingAt} from "./rigthings.js";

/** Blocks the step's top is above the soles (a half block: paint.js STEP_BLOCK). */
const STEP_TOP = 0.5;
/** Blocks from the step's middle towards the open side (the sign's side) at which the piece lies, and from the piece back to the feet (the smallest body reaches 0.86 blocks high at 0.4 ahead: tests/frontier_farmcarry.mjs). */
const LAY_SIDE = 0.1, REACH = 0.45;
/** Blocks the soles are above the level of the ground (the person stands on the ground block's top). */
const SOLES_ABOVE_LEVEL = 1;
/** Unit vectors, by the side a pile's sign is on, of the open side of the step (where the person stands: the sign's side of the row). */
const OPEN = {s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0]};

/**
 * Pure function. The place of a good's pile on a town's square, the step beside it, and the spot a person delivers a piece from. Null when the town's square has no pile of the good.
 *
 * @param {{cx: number, cz: number, stock: Object<string, number>, y?: number}} town - the town plan (layout.js) @param {string} good @param {string} [thing] - the model of the piece that is delivered
 * @returns {{at: number[], step: number[], stand: number[], yaw: number, place: {pos: number[], rot: number[]}}|null} at = the plinth's cell [x, z]; step = the receiving step's cell; stand = [x, z] of the feet; yaw = the way they face (0 faces -z); place = where the piece lies on the step
 * @example pileSpot({cx: 100, cz: 200, stock: {grain: 5}}, "grain").step // [93, 192] (the plinth cell is [92, 192])
 * @example pileSpot({cx: 100, cz: 200, stock: {grain: 5}}, "wine") // null
 */
export function pileSpot(town, good, thing = "sheaf") {
  const pile = squareSpots(town, Object.keys(town.stock)).piles.find(p => p.good === good);
  if (!pile) return null;
  const step = stepOf(pile), [ox, oz] = OPEN[pile.face], middle = [step[0] + 0.5, step[1] + 0.5];
  const lay = [middle[0] + ox * LAY_SIDE, middle[1] + oz * LAY_SIDE], stand = [lay[0] + ox * REACH, lay[1] + oz * REACH], yaw = faceYaw(stand, lay);
  return {at: pile.at, step, stand, yaw, place: lyingAt(thing, lay, levelOf(town) + SOLES_ABOVE_LEVEL + STEP_TOP, yaw)};
}
