/**
 * Countryside: crop fields, orchards, barnyards with penned animals, windmills and travellers' camps. Each is a small flat plot
 * (a levelled disc blended into the land) with a layout drawn in a frame turned a random quarter turn. Natural placement (kinds.js)
 * scatters them around towns and beside roads.
 */
import {ID} from "../blocks.js";
import {hash3, rng} from "../noise.js";
import {makeFrame, levelTerrain, discTarget, pick, ladderId} from "./kit.js";
import {drawHouse, drawWell, drawLamp} from "./buildings.js";
import {lookFor, paletteAt} from "../doors/palettes.js";
import {drawGableRoof, offsetFrame, plantTree} from "./townparts.js";
import {emitFarmer} from "./finds/common.js";
import {drawStripFields} from "../fields/layout.js";
import {atLeast, ERA_FARMS} from "../world/era.js";
import {campRecipe, orchardRecipe, barnyardRecipe, windmillRecipe} from "./farmvariants.js";
import {drawCamp} from "./camps.js";

/** Blend width from a plot back into the land, and the sky clearing height. */
const BLEND = 4, CLEAR_ABOVE = 20;
/** Plateau radius (flat disc) per farmstead type. Plans reach PLATEAU + BLEND from the middle. */
export const PLATEAU = {fields: 12, orchard: 12, barnyard: 19, windmill: 9, camp: 8};
export const FARM_TYPES = Object.keys(PLATEAU).filter(t => t !== "camp");
const CROPS = ["crop_wheat", "crop_cabbage", "crop_sunflower", "crop_carrot", "crop_potato"]; // carrots and potatoes: the larder (gaps/larder/)
const SALT = 7500;
/** Wheat grows in stages down a plot: the first row is sprouts, the last young wheat, the rows between (where the farmer picks) are ripe. */
const STAGE_BY_ROW = {1: "_sprout", 5: "_young"};
/** Crops that have a block per growth stage (the crop key plus the stage suffix). */
const STAGED_CROPS = new Set(["crop_wheat", "crop_carrot", "crop_potato"]);
/** The crop cells (plot-local u, v) a farmer picks in each plot: a zigzag down the rows. */
export const FARMER_CELLS = [[-1, 2], [1, 3], [-1, 4]];

/** Pure function. Half size of a plan rectangle for a type. @example reachOf("camp") // 12 */
export const reachOf = type => PLATEAU[type] + BLEND;

/** Command. A fence ring from (u0, v0) to (u1, v1) at L + 1 with a one block gate in the middle of the v0 side. */
function fenceRing(f, L, u0, v0, u1, v1, gateU = 0) {
  f.fill(u0, L + 1, v0, u1, L + 1, v0, ID.fence); f.fill(u0, L + 1, v1, u1, L + 1, v1, ID.fence);
  f.fill(u0, L + 1, v0, u0, L + 1, v1, ID.fence); f.fill(u1, L + 1, v0, u1, L + 1, v1, ID.fence);
  f.mb("gate_oak", gateU, L + 1, v0, 0);
}

/**
 * Command. One crop plot: tilled soil with rows of a crop, a water channel down the middle, a fence and a scarecrow.
 * Local u -3..3 across, v 0..6 deep, gate at u = 0 on the v = 0 side.
 */
export function drawPlot(f, L, crop) {
  f.fill(-3, L, 0, 3, L, 6, ID.tilled);
  f.fill(-3, L + 1, 0, 3, L + 4, 6, 0, id => id !== 0);
  for (let v = 1; v <= 5; v++) for (const u of [-2, -1, 1, 2]) f.set(u, L + 1, v, ID[STAGED_CROPS.has(crop) && STAGE_BY_ROW[v] ? crop + STAGE_BY_ROW[v] : crop]);
  f.fill(0, L, 1, 0, L, 5, ID.water_8);
  fenceRing(f, L, -3, 0, 3, 6);
  f.set(0, L, 0, ID.gravel);
  f.fill(2, L + 1, 5, 2, L + 2, 5, ID.fence); f.set(2, L + 3, 5, ID.fluff_orange); f.set(1, L + 2, 5, ID.fluff_yellow); f.set(3, L + 2, 5, ID.fluff_yellow);
}

/** Command. Four crop plots around a crossing of gravel paths with a hay stack and a farmer. */
function drawFields(b, f, L, r) {
  f.fill(-9, L, -2, 9, L, 1, ID.gravel); f.fill(-1, L, -9, 1, L, 8, ID.gravel);
  f.fill(-9, L + 1, -2, 9, L + 4, 1, 0, id => id !== 0);
  const order = [r(), r(), r(), r()].map(x => CROPS[Math.floor(x * CROPS.length)]);
  const plots = [[-5, -9], [5, -9], [-5, 2], [5, 2]];
  plots.forEach(([du, dv], i) => drawPlot(offsetFrame(f, du, dv), L, order[i]));
  f.fill(-8, L + 1, -1, -7, L + 2, -1, ID.hay_bale); f.set(-8, L + 3, -1, ID.hay_bale);
  emitFarmer(f, L, {home: [2, -1], stack: [-6, -1], crops: plots.flatMap(([du, dv], i) => FARMER_CELLS.map(([u, v]) => [du + u, dv + v, L + 1, ID[order[i]]]))});
}

/** Pure function. `n` tree positions along one axis, `spacing` apart and centred on 0. @example treeOffsets(3, 6) // [-6, 0, 6] */
export const treeOffsets = (n, spacing) => Array.from({length: n}, (_, i) => Math.round((i - (n - 1) / 2) * spacing));

/** Command. A fenced grid of fruit trees with a gate side, from a recipe (farmvariants.js orchardRecipe): tree kinds, count, spacing, crooked or even, a path, what stands by the gate. */
function drawOrchard(b, f, L, r, recipe) {
  const {n, spacing, stock, jitter, path, gate, grass, half} = recipe;
  f.fill(-10, L, -10, 10, L, 10, ID.grass); f.fill(-10, L + 1, -10, 10, L + 12, 10, 0, id => id !== 0);
  for (let u = -half; u <= half; u++) for (let v = -half; v <= half; v++) if (r() < grass) f.set(u, L + 1, v, ID.tallgrass);
  if (path) f.fill(0, L, -half, 0, L, half, ID.gravel);
  for (const u of treeOffsets(n, spacing)) for (const v of treeOffsets(n, spacing)) {
    if (path && u === 0) continue;
    const ju = jitter ? Math.floor(r() * 3) - 1 : 0, jv = jitter ? Math.floor(r() * 3) - 1 : 0;
    plantTree(b, stock[Math.floor(r() * stock.length)], Math.floor(r() * 1e9), f.wx(u + ju, v + jv), L + 1, f.wz(u + ju, v + jv));
  }
  fenceRing(f, L, -half, -half, half, half);
  f.set(0, L + 1, half, 0);
  if (gate === "hay") { f.set(2, L + 1, half - 1, ID.hay_bale); f.set(3, L + 1, half - 1, ID.hay_bale); f.set(2, L + 2, half - 1, ID.hay_bale); }
  else if (gate === "crates") { f.set(-2, L + 1, half - 1, ID.crate); f.set(-3, L + 1, half - 1, ID.barrel); f.set(-2, L + 2, half - 1, ID.crate); }
  else if (gate === "flowers") for (const u of [-3, -2, 2, 3]) f.set(u, L + 1, half - 1, [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl][(u + 3) % 3]);
  f.spawn("gnome", 0, L + 1, half - 2);
}

/**
 * Command. A barn: oak plank walls with log posts, a wide front opening, a red gabled roof, hay inside and a hayloft ladder.
 * Local u -hw..hw, v 0..d - 1, front at v = 0.
 */
function drawBarn(f, L, hw, d, roof = "shingle_red") {
  const H = 5;
  f.fill(-hw, L, 0, hw, L, d - 1, ID.oak_planks);
  f.fill(-hw, L + 1, 0, hw, L + H, d - 1, ID.oak_planks); f.fill(-hw + 1, L + 1, 1, hw - 1, L + H + hw + 2, d - 2, 0);
  for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1], [-hw, Math.floor(d / 2)], [hw, Math.floor(d / 2)]]) f.fill(u, L + 1, v, u, L + H, v, ID.oak_log);
  f.mb("door_barn", -1, L + 1, 0, 0, {corner: true}); f.fill(-2, L + 4, 0, 2, L + 4, 0, ID.oak_log);
  f.set(-hw, L + 3, Math.floor(d / 2) + 1, ID.glass); f.set(hw, L + 3, Math.floor(d / 2) + 1, ID.glass);
  drawGableRoof(f, {y0: L + H + 1, hw, d, family: roof, wall: "oak_planks"});
  f.fill(-hw + 1, L + 4, 1, hw - 1, L + 4, d - 2, ID.oak_planks); f.fill(-1, L + 4, 1, 0, L + 4, 3, 0);
  f.fill(1, L + 1, d - 2, 1, L + 3, d - 2, ladderId(f.face(0))); // turned with the frame: ladder_n belongs to a barn whose back wall lies south
  for (const [u, v] of [[-hw + 1, d - 2], [-hw + 2, d - 2], [-hw + 1, d - 3], [hw - 1, d - 2], [hw - 2, d - 2]]) f.set(u, L + 1, v, ID.hay_bale);
  f.set(-hw + 1, L + 2, d - 2, ID.hay_bale);
  f.set(1, L + 3, 1, ID.hang_lantern); // under the loft floor (the loft hatch is at u -1 and 0)
}

/** Command. A pen: fence ring around a trough and straw, with sheep, a horse and goats spawning inside. */
function drawPen(f, L, hw, d0, d1, animals) {
  f.fill(-hw, L, d0, hw, L, d1, ID.grass); f.fill(-hw, L + 1, d0, hw, L + 4, d1, 0, id => id !== 0);
  f.fill(-hw, L + 1, d0, hw, L + 1, d0, ID.fence); f.fill(-hw, L + 1, d1, hw, L + 1, d1, ID.fence);
  f.fill(-hw, L + 1, d0, -hw, L + 1, d1, ID.fence); f.fill(hw, L + 1, d0, hw, L + 1, d1, ID.fence);
  f.mb("gate_oak", 0, L + 1, d1, 2);
  f.fill(-1, L, d0 + 1, 1, L, d0 + 1, ID.water_8); f.fill(-2, L, d0 + 1, -2, L, d0 + 1, ID.stone_brick); f.fill(2, L, d0 + 1, 2, L, d0 + 1, ID.stone_brick);
  f.fill(-1, L, d0, 1, L, d0, ID.stone_brick); f.fill(-1, L, d0 + 2, 1, L, d0 + 2, ID.stone_brick);
  f.set(hw - 1, L + 1, d0 + 1, ID.hay_bale); f.set(hw - 1, L + 1, d0 + 2, ID.hay_bale);
  animals.forEach(([kind, u, v]) => f.spawn(kind, u, L + 1, v));
}

/** Where the animals of the big pen stand (the first `flock.length` spots are used), in pen cells. */
const FLOCK_AT = [[-3, -9], [2, -10], [4, -8], [-5, -7], [0, -12]];

/** Command. Barn, farmhouse, a well, and two pens around a fenced yard, from a recipe (farmvariants.js barnyardRecipe): barn and house size, which side the barn stands, the animals; the roof follows the place's look. */
function drawBarnyard(b, f, L, r, look, recipe) {
  const {barnHw, barnD, barnSide: side, houseHw, houseD, flock, small} = recipe;
  f.fill(-12, L, -4, 12, L, 14, ID.grass); f.fill(-12, L + 1, -4, 12, L + 14, 14, 0, id => id !== 0);
  f.fill(-3, L, -3, 3, L, 3, ID.gravel);
  drawWell(offsetFrame(f, 0, 0), L);
  drawBarn(offsetFrame(f, 6 * side, 5), L, barnHw, barnD, look.gable);
  drawHouse(offsetFrame(f, -7 * side, 5), {L, hw: houseHw, d: houseD, H: 3, wall: look.walls[0], beam: look.beam, floor: look.floor, door: look.door, roof: look.gable, variant: 0, flowers: true, chimney: true});
  f.spawn("gnome", -7 * side, L + 1, 8);
  drawPen(f, L, 7, -14, -5, flock.map((kind, i) => [kind, ...FLOCK_AT[i % FLOCK_AT.length]]));
  drawPen(offsetFrame(f, 12 * side, 0), L, 3, -4, 2, small.map((kind, i) => [kind, 2 * i - (small.length - 1), -1]));
  drawLamp(f, -4, L, 3); drawLamp(f, 4, L, 3);
}

/** Height of a block's middle above its floor. */
const HUB_CENTRE = 0.5;
/** The windmill that every older world has and that finds/windmillfarm.js draws: tower half width, wall height, the height where the tower steps in, sail length (no look: stone and plaster, red cap). */
export const CLASSIC_WINDMILL = {R: 3, H: 9, step: 5, sail: 5};

/**
 * Command. A stone windmill: tapered tower, a cap, a hub with turning sails (a prop) on an axle through the wall, a door and a ladder up the inside. Front at v = 0.
 *
 * @param {object} f - frame centred on the tower
 * @param {number} L - ground y
 * @param {{R: number, H: number, step: number, sail: number, wall?: number, cap?: number}} [recipe] - farmvariants.js windmillRecipe; the default is the classic mill
 * @param {object} [look] - the place's look (doors/palettes.js): with it the upper wall and the cap come from the place's palette (a recipe's `wall` and `cap` pick among them), without it plaster and a red cap
 */
export function drawWindmill(f, L, recipe = CLASSIC_WINDMILL, look = null) {
  const {R, H, step, sail} = recipe;
  const upper = look ? ID[look.walls[recipe.wall % look.walls.length]] : ID.plaster_white, cap = look ? ID[look.gable] : ID.shingle_red;
  f.fill(-R, L, -R, R, L, R, ID.stone_brick);
  for (let y = L + 1; y <= L + H; y++) {
    const hw = y - L > step ? R - 1 : R;
    f.fill(-R, y, -R, R, y, R, 0);
    f.fill(-hw, y, -hw, hw, y, hw, y - L < 3 ? ID.stone_brick : upper); f.fill(-hw + 1, y, -hw + 1, hw - 1, y, hw - 1, 0);
  }
  f.fill(-1, L + 1, -R - 1, 1, L + 3, -R - 1, 0); f.set(0, L, -R - 1, ID.stone_brick); // a doorstep: land features (ice mounds, rocks) must not stand in front of the door
  f.mb("door_oak", 0, L + 1, -R, 0); f.set(0, L + 3, -R, ID.oak_log); // the door in the front wall (it was a bare 2 x 2 gap), a log lintel over it
  f.fill(-R + 1, L + step, -R + 1, R - 1, L + step, R - 1, ID.stone_brick); f.fill(-R + 2, L + step, -R + 2, R - 2, L + step, R - 2, 0); // a ledge ring one in from the wall: the narrower tower above stands on it (it floated over the hollow lower tower)
  for (let y = L + 1; y <= L + H; y++) {
    if (y - L <= step) f.set(1, y, R - 1, ID.stone_brick); // a post behind the ladder, in the lower tower, where the wall is one block further out
    f.set(1, y, R - 2, ladderId(f.face(0))); // one ladder column the whole way up, against that post and then the stepped-in wall
  }
  for (const [u, y, v] of [[-1, 4, -R], [1, 4, -R], [0, step + 2, -R + 1]]) f.set(u, L + y, v, ID.glass); // the upper window sits in the wall, which is one block in from the lower one
  for (let k = 0; k <= 2; k++) f.fill(-R + 1 + k, L + H + 1 + k, -R + 1 + k, R - 1 - k, L + H + 1 + k, R - 1 - k, cap);
  f.fill(0, L + H, 0, 0, L + H, 0, 0);
  const wallV = -(R - 1), hubV = wallV - 2, y = L + H - 1, axle = f.rot & 1 ? ID.oak_log_x : ID.oak_log_z; // the upper wall is at v = -2; the axle runs along v
  f.set(0, y, wallV - 1, axle); // the axle joins the hub to the wall
  f.set(0, y, hubV, axle); // the hub block, clear of the lower tower below it
  f.prop("sails", 0, y + HUB_CENTRE, hubV, {rot: f.rot, length: sail}); // the sails are a prop that turns about the axle (finds/propkinds.js)
  f.spawn("gnome", 0, L + 1, 0);
}

/** Command. Dispatch to the drawing of a type. */
const DRAW = {fields: drawFields, orchard: drawOrchard, barnyard: drawBarnyard, windmill: (b, f, L, r, look, recipe) => drawWindmill(f, L, recipe, look), camp: (b, f, L, r, look, recipe) => drawCamp(f, L, recipe)};
/** Pure function of the seed. The recipe of a plot (farmvariants.js), or null for strip fields, which draw their own variety from the plan seed. @example recipeOf("camp", 5).tents.length // 1 */
const RECIPES = {orchard: orchardRecipe, barnyard: barnyardRecipe, windmill: windmillRecipe, camp: campRecipe};
export const recipeOf = (type, seed) => RECIPES[type]?.(seed) ?? null;

/**
 * Query. Plans one countryside plot.
 *
 * @param {object} gen
 * @param {{x: number, z: number, L: number, type: string}} spec - middle, ground level, type ("fields", "orchard", "barnyard", "windmill", "camp")
 * @returns {{rect: number[], parts: object[], kind: string, type: string, centre: number[], radius: number}}
 */
export function planFarm(gen, spec) {
  const {x, z, L, type} = spec, seed = hash3(gen.seed, x, z, SALT), reach = reachOf(type);
  const rect = [x - reach, z - reach, x + reach, z + reach], rot = seed & 3, recipe = recipeOf(type, seed);
  const draw = b => {
    levelTerrain(b, discTarget(x, z, L, PLATEAU[type], BLEND), CLEAR_ABOVE);
    const frame = makeFrame(b, x, z, rot);
    if (type === "fields" && atLeast(gen, ERA_FARMS)) drawStripFields(frame, L, rng(seed)); // new worlds lie in strips; older worlds keep the four plots exactly (the era gate)
    else DRAW[type](b, frame, L, rng(seed), lookFor(paletteAt(gen, x, z), seed), recipe);
  };
  return {rect, parts: [{rect, draw}], kind: type === "camp" ? "camp" : "farm", type, recipe, centre: [x, z], radius: reach};
}
