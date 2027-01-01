/**
 * The door kit of a house: the small things a household keeps in the lane strip beside its front door for the evening (a lantern post, a bench, a chopping block, the firewood), as
 * stable world places that the painter draws and the evening acts (evening.js) walk to. One module decides every cell, so a painted block and the place the person walks to are one thing.
 * The strip is the margin row (v = -1) on the side of the door away from the tool post: town3 reserved the four cells door-4 .. door-1 for it (u = doorU - 1 .. doorU - 4).
 * Every cell, size and height here is invented, not approved by owner.
 *
 * Glossary: kit = the places below; stand = the world cell centre a person stands on to use a place (one row further out, in the lane); seat = a place on the bench where a person sits (the bench holds two:
 * meals/hall.js SEAT_SIDE); lamp = the cell above the lantern post where the lantern block stands while it is lit; post = the fence post the lantern stands on.
 */
import {BENCH_TOP} from "./meals/hall.js";
/** Blocks a seat of the bench is off the bench cell's middle along the bench: a body is 0.6 wide (walk.js BODY), so at 0.2 it spans 0..0.6 of the cell and never reaches a block of the next cell (bodies.js restTop needs the body to fit). Not approved by owner. */
const SEAT_SIDE = 0.2;

/** Cells from the door, on the side of lower u, of each place of the kit (town3's reservation: door-1 .. door-4). */
export const KIT_SIDE = {lantern: -1, bench: -2, block: -3, pile: -4};
/**
 * Blocks high the lantern's post is: none, the lantern stands on the ground beside the door. A gnome's hand reaches only about 1.1 above its soles (shoulder 0.8, arm 0.34), and a lantern block on a post
 * would hang its handle 1.4 up, out of reach (the tool pegs of the racks hang at 0.8 for the same reason).
 */
export const LANTERN_POST_HEIGHT = 0;
/** Blocks high the chopping block is (a whole log block stood on end: a stump; the axe strikes its top, chest high for a gnome like the smith's anvil). */
export const BLOCK_HEIGHT = 1;
/** The world facing (0 n, 1 e, 2 s, 3 w) of a house front for the face of its lot. */
const FRONT = {n: 0, e: 1, s: 2, w: 3};

/** Pure function. Yaw (0 faces -z, as rigscene facing) of a person looking along a world facing. @example yawOfFacing(0) // 0 @example yawOfFacing(2) // Math.PI */
export const yawOfFacing = f => [0, -Math.PI / 2, Math.PI, Math.PI / 2][f];

/** Pure function. The block centre {x, y, z} of world cell [x, z] at surface height y. @example centre([3, 4], 41) // {x: 3.5, y: 41, z: 4.5} */
const centre = ([x, z], y) => ({x: x + 0.5, y, z: z + 0.5});

/**
 * Pure function. The door kit of a house.
 *
 * @param {{at: (u: number, v: number) => number[], face: (lf: number) => number}} fr - homepaint.js homeFrame of the house @param {number} doorU - the door's column @param {number} y - surface height of the lot (levelOf + 1)
 * @returns {{lantern: {x: number, y: number, z: number, lamp: {x: number, y: number, z: number}, stand: {x: number, z: number}}, bench: {x: number, y: number, z: number, top: number, facing: number, seats: Array<{x: number, z: number, top: number, side: number}>, stand: {x: number, z: number}},
 *   block: {x: number, y: number, z: number, top: number, stand: {x: number, z: number}}, pile: {x: number, y: number, z: number, stand: {x: number, z: number}}}}
 * @example const fr = {at: (u, v) => [10 + u, 20 - v], face: lf => [2, 1, 0, 3][lf]}; doorKit(fr, 3, 41).bench // x 11.5 (u = 1), y 41, z 21.5, facing 2 (the sitters look out over the lane)
 */
export function doorKit(fr, doorU, y) {
  const cell = side => fr.at(doorU + side, -1), standOf = side => { const [x, z] = fr.at(doorU + side, -2); return {x: x + 0.5, z: z + 0.5}; };
  const lantern = {...centre(cell(KIT_SIDE.lantern), y), stand: standOf(KIT_SIDE.lantern)};
  lantern.lamp = {...centre(cell(KIT_SIDE.lantern), y + LANTERN_POST_HEIGHT)};
  const benchCell = centre(cell(KIT_SIDE.bench), y), facing = fr.face(0), along = [fr.at(doorU + 1, -1)[0] - fr.at(doorU, -1)[0], fr.at(doorU + 1, -1)[1] - fr.at(doorU, -1)[1]];
  const bench = {...benchCell, top: BENCH_TOP, facing, stand: standOf(KIT_SIDE.bench), seats: [-1, 1].map(side => ({x: benchCell.x + along[0] * side * SEAT_SIDE, z: benchCell.z + along[1] * side * SEAT_SIDE, top: y + BENCH_TOP, side}))};
  const block = {...centre(cell(KIT_SIDE.block), y), top: y + BLOCK_HEIGHT, stand: standOf(KIT_SIDE.block)};
  const pile = {...centre(cell(KIT_SIDE.pile), y), stand: standOf(KIT_SIDE.pile)};
  return {lantern, bench, block, pile};
}

/**
 * Command. Draws the kit's blocks: the lantern post (none today), the bench (a furniture piece facing the lane) and the chopping block. The lantern block itself is not drawn here: it is set down and taken up by the evening act.
 * @param {(x: number, y: number, z: number, id: number) => void} put @param {ReturnType<typeof doorKit>} kit @param {{post: number, bench: number, block: number, crate: number}} ids @param {{x: number, y: number, z: number}} tool - the house's tool place (places.js): where the crate stands - block ids: the fence, the bench facing the lane, the log block
 */
export function paintKit(put, kit, ids, tool) {
  for (let k = 0; k < LANTERN_POST_HEIGHT; k++) put(Math.floor(kit.lantern.x), kit.lantern.y + k, Math.floor(kit.lantern.z), ids.post);
  // the tool place of the house is a crate by the door (the caller clears the post above it): the household's lantern is kept in it (evening.js)
  put(Math.floor(tool.x), tool.y, Math.floor(tool.z), ids.crate);
  put(Math.floor(kit.bench.x), kit.bench.y, Math.floor(kit.bench.z), ids.bench);
  for (let k = 0; k < BLOCK_HEIGHT; k++) put(Math.floor(kit.block.x), kit.block.y + k, Math.floor(kit.block.z), ids.block);
}

export {FRONT};
