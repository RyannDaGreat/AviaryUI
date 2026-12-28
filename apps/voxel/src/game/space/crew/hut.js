/**
 * The small house a captain gnome builds by the pad (wealth.js TIERS `hut`): a 3 by 3 hut of planks, a door gap facing the pad and a lantern inside.
 * Real blocks in the world (they are saved like any block the world changes). The slots are corners of the yard beside the waving spots; a slot that is
 * not level, or has anything in it, is skipped for the next.
 */
import {ID, SOLID} from "../../blocks.js";
import {localToWorld} from "./visit.js";

/** Ship-local [x, z] of the centres of the hut slots: behind the unloading site's side of the pad, clear of the lane and the waving spots. */
export const HUT_SLOTS = [[-14, -13], [-14, 13], [-20, -13], [-20, 13]];
/** The hut's height in blocks (two of wall, one of roof) and the free air a hut needs above its floor. */
const HUT_HEIGHT = 3;
/** How far above and below the pad's ground the ground of a hut may be (blocks): a hut stands on the yard's level, never on a roof or in a pit. */
const GROUND_REACH = 1;

/**
 * Pure function. The blocks of a hut around a centre, as [dx, dy, dz, block key] with dy 0 the first layer above the ground: walls two high with a door gap
 * (two high) on the side `door` ("n" = toward -z, "s" = +z, "e" = +x, "w" = -x), a roof, a lantern on the floor in the middle. Air cells (the door gap) are listed
 * with the key "air" so that building clears them.
 * @param {"n"|"s"|"e"|"w"} door
 * @returns {Array<[number, number, number, string]>}
 * @example hutCells("n").length // 27 (a 3x3x3 cube, every cell set)
 * @example hutCells("n").filter(c => c[3] === "air").length // 3 (the door gap, and the air over the lantern)
 * @example hutCells("s").find(c => c[3] === "lantern") // [0, 0, 0, "lantern"]
 */
export function hutCells(door) {
  const gap = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}[door];
  if (!gap) throw new Error(`hut: no side "${door}"`);
  const cells = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy < HUT_HEIGHT; dy++) {
    const wall = dx !== 0 || dz !== 0, roof = dy === HUT_HEIGHT - 1, atDoor = dx === gap[0] && dz === gap[1] && !roof;
    cells.push([dx, dy, dz, atDoor ? "air" : roof || wall ? "oak_planks" : dy === 0 ? "lantern" : "air"]);
  }
  return cells;
}

/**
 * Pure function. The side of a hut that faces a point: the axis along which the point is farther.
 * @example doorToward([0, 0], [10, 2]) // "e"
 * @example doorToward([0, 0], [1, -9]) // "n"
 */
export const doorToward = ([x, z], [tx, tz]) => Math.abs(tx - x) >= Math.abs(tz - z) ? (tx > x ? "e" : "w") : (tz > z ? "s" : "n");

/**
 * Query. The floor level of a hut centred on world [x, z]: every one of its 9 columns has the same ground (solid block top) near the pad's level, and the 3 layers
 * above are air. Null when the spot does not fit (uneven, inside something, or its columns are not loaded).
 * @param {{getBlock: Function}} world @param {number} x @param {number} z @param {number} level - y of the pad's ground @returns {number|null} y of the first layer above the ground
 */
export function hutFloor(world, x, z, level) {
  let ground = null;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    let y = level + GROUND_REACH;
    while (y > level - GROUND_REACH && !SOLID[world.getBlock(x + dx, y, z + dz)]) y--;
    if (ground !== null && y !== ground) return null;
    ground = y;
  }
  if (!SOLID[world.getBlock(x, ground, z)]) return null; // no ground within reach (or the column is not loaded: air all the way)
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 1; dy <= HUT_HEIGHT; dy++) if (world.getBlock(x + dx, ground + dy, z + dz) !== 0) return null;
  return ground + 1;
}

/**
 * Command. Builds a hut in the first slot that fits (the slot to try first comes from `first`, so two gnomes do not both want the same). Returns where it stands
 * ([x, y, z] of the lantern's cell, the middle of the floor) or null when no slot fits or the ground is not loaded.
 * @param {object} world @param {{x: number, y: number, z: number}} pad @param {number} heading @param {number} first - slot to try first (any integer)
 * @returns {number[]|null}
 */
export function buildHut(world, pad, heading, first) {
  for (let k = 0; k < HUT_SLOTS.length; k++) {
    const [x, z] = localToWorld(pad, heading, HUT_SLOTS[(first + k) % HUT_SLOTS.length]).map(Math.round);
    const y = hutFloor(world, x, z, pad.y);
    if (y === null) continue;
    for (const [dx, dy, dz, key] of hutCells(doorToward([x, z], [pad.x, pad.z]))) if (world.setBlock(x + dx, y + dy, z + dz, ID[key]) === -1) return null;
    return [x, y, z];
  }
  return null;
}
