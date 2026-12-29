/**
 * The travellers' camp (variety295): tents of three shapes in their own colours, a fire with its seating, small extras and a trader, all read from a recipe (farmvariants.js campRecipe).
 * Everything lies inside the 15 x 15 block square the camp has always cleared (farms.js PLATEAU.camp).
 */
import {ID} from "../blocks.js";
import {hash3} from "../noise.js";
import {slabId} from "./kit.js";
import {drawLamp} from "./buildings.js";
import {offsetFrame} from "./townparts.js";
import {frontSpec, drawFront} from "../shops/fronts.js";

/** Hash salt of the camp trader's front (shops/fronts.js). */
const CAMP_SALT = 7314;
/** Half width of the cleared square, and its height in blocks above the ground. */
const CLEAR_HALF = 7, CLEAR_UP = 5;
/** Where a tent of each slot stands (its local origin, in camp cells), by shape: the origin is the middle of the tent's width and its near end. */
const TENT_AT = {0: {aframe: [-5, 1], lean: [-5, 1], pyramid: [-5, 3]}, 1: {aframe: [-5, -6], lean: [-5, -6], pyramid: [-5, -4]}};
/** The fire, and the cells round it where people sit. */
const FIRE = [0, -2], SEATS = [[-2, -2], [2, -2], [0, -4], [-1, 0], [1, 0]];
/** Where the small extras stand: the first extra takes the first spot and so on (free ground east and north of the fire). */
const EXTRA_AT = [[3, -6], [-1, -6], [4, -1]];
/** The lamp post beside the fire. */
const LAMP_AT = [5, -4];
/** Where the trader's front stands. */
const TRADER_AT = [4, 3];
/** Where the animal lies. */
const ANIMAL_AT = [1, -3];

/** Pure function. The wool block key of a tent cell: stripes along the tent, a checker, or one colour with the other along its edges. @example tentWool({a: "red", c: "white", pattern: "stripes"}, 0, 1) // "fluff_white" */
export function tentWool({a, c, pattern}, u, v) {
  const first = pattern === "stripes" ? v % 2 === 0 : pattern === "checker" ? (u + v) % 2 === 0 : Math.abs(u) < 2;
  return `fluff_${first ? a : c}`;
}

/** Command. One tent in a frame whose origin is the tent's near end: a ridge tent (A-frame), a pyramid or a lean-to, with a bed and a crate inside. */
function drawTent(t, L, tent) {
  const wool = (u, v) => ID[tentWool(tent, u, v)];
  if (tent.shape === "aframe") {
    for (let u = -2; u <= 2; u++) for (let v = 0; v < tent.len; v++) t.set(u, L + 3 - Math.abs(u), v, wool(u, v));
    t.set(0, L + 1, Math.floor(tent.len / 2), ID.cot); t.set(0, L + 1, tent.len - 1, ID.crate);
  } else if (tent.shape === "pyramid") {
    for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) t.set(u, L + 3 - Math.max(Math.abs(u), Math.abs(v)), v, wool(u, v));
    t.set(0, L + 1, 0, ID.cot); t.set(1, L + 1, 1, ID.crate);
  } else {
    for (let u = -2; u <= 2; u++) for (let v = 0; v < tent.len; v++) t.set(u, L + 2 + Math.floor((2 - u) / 2), v, wool(u, v));
    t.fill(-2, L + 1, 0, -2, L + 3, tent.len - 1, ID[`fluff_${tent.c}`]);
    t.set(1, L + 1, Math.floor(tent.len / 2), ID.cot); t.set(1, L + 1, tent.len - 1, ID.barrel);
  }
}

/** Command. The seats round the fire: logs, stone blocks, plank slabs, or none. */
function drawSeating(f, L, seating) {
  const id = {logs: ID.oak_log, stones: ID.stone_brick, benches: slabId("oak_planks"), none: 0}[seating];
  if (id) for (const [u, v] of SEATS) f.set(u, L + 1, v, id);
}

/** Command. One small extra whose first cell is (u, v): a log pile, supplies, a washing line, a spare bed or a hay stack. The tripod belongs to the fire and takes no spot. */
function drawExtra(f, L, kind, u, v) {
  if (kind === "woodpile") { f.set(u, L + 1, v, ID.oak_log); f.set(u + 1, L + 1, v, ID.oak_log); f.set(u, L + 2, v, ID.oak_log); }
  else if (kind === "supplies") { f.set(u, L + 1, v, ID.crate); f.set(u + 1, L + 1, v, ID.barrel); f.set(u, L + 2, v, ID.crate); }
  else if (kind === "drying") { for (const du of [0, 2]) f.fill(u + du, L + 1, v, u + du, L + 3, v, ID.fence); f.fill(u, L + 3, v, u + 2, L + 3, v, ID.fence); f.set(u + 1, L + 2, v, ID.fluff_white); }
  else if (kind === "bedroll") f.set(u, L + 1, v, ID.cot);
  else if (kind === "hay") { f.set(u, L + 1, v, ID.hay_bale); f.set(u + 1, L + 1, v, ID.hay_bale); f.set(u, L + 2, v, ID.hay_bale); }
}

/**
 * Command. A camp drawn from its recipe, at ground level L in a frame whose origin is the camp's middle.
 *
 * @param {object} f - camp frame
 * @param {number} L - ground y
 * @param {object} recipe - farmvariants.js campRecipe
 */
export function drawCamp(f, L, recipe) {
  f.fill(-CLEAR_HALF, L + 1, -CLEAR_HALF, CLEAR_HALF, L + CLEAR_UP, CLEAR_HALF, 0, id => id !== 0);
  for (const tent of recipe.tents) drawTent(offsetFrame(f, ...TENT_AT[tent.slot][tent.shape]), L, tent);
  f.set(FIRE[0], L + 1, FIRE[1], ID.campfire);
  drawSeating(f, L, recipe.seating);
  if (recipe.extras.includes("tripod")) { for (const du of [-1, 1]) f.fill(FIRE[0] + du, L + 1, FIRE[1], FIRE[0] + du, L + 3, FIRE[1], ID.fence); f.fill(FIRE[0] - 1, L + 3, FIRE[1], FIRE[0] + 1, L + 3, FIRE[1], ID.oak_log); }
  recipe.extras.filter(k => k !== "tripod").forEach((kind, i) => drawExtra(f, L, kind, ...EXTRA_AT[i]));
  drawLamp(f, LAMP_AT[0], L, LAMP_AT[1]);
  if (recipe.animal) f.spawn(recipe.animal, ANIMAL_AT[0], L + 1, ANIMAL_AT[1]);
  drawFront(offsetFrame(f, ...TRADER_AT), L, frontSpec(recipe.trader, hash3(f.ox, L, f.oz, CAMP_SALT), "camp"));
}
