/**
 * The miner's safety rules, as pure checks over a `kindAt(x, y, z)` (kinds.js). A block is broken only when these say so.
 * Dangers that stay real for a careful miner: a fall of more than FALL_OK blocks, a tunnel flooded by a liquid that was behind a wall, loose gravel or sand
 * falling into a tunnel, being in the dark. The rules below make a careful miner avoid all of them; an unlit or unsealed plan can still meet them.
 */
import {K, DIRS, breakable, liquid} from "./kinds.js";

/** Deepest fall (blocks) a miner takes willingly: walk.js DROP_MAX, and Minecraft's first block that hurts is the fourth. */
export const FALL_OK = 3;

/**
 * Pure function (given kindAt). Whether breaking the block at `cell` is safe.
 *  - purpose "path": the miner will stand in this cell (a tunnel cell). Gravel, sand, water or lava above it would fall or flow into the tunnel: not safe.
 *  - purpose "extract": the miner only takes the block out (an ore). Gravel above falls into the hole, away from the miner: safe. A liquid above floods the hole: not safe.
 *  - in both: a liquid beside the cell flows in and floods the way: not safe. Bedrock and liquids cannot be broken.
 * @param {(x: number, y: number, z: number) => number} kindAt
 * @param {number[]} cell @param {"path"|"extract"} purpose
 * @returns {boolean}
 * @example // stone with gravel above: safeToBreak(kindAt, [3, 5, 3], "path") === false, and "extract" === true
 */
export function safeToBreak(kindAt, [x, y, z], purpose) {
  if (!breakable(kindAt(x, y, z))) return false;
  const above = kindAt(x, y + 1, z);
  if (liquid(above)) return false;
  if (above === K.FALL && purpose === "path") return false;
  return DIRS.every(([dx, dz]) => !liquid(kindAt(x + dx, y, z + dz)));
}

/**
 * Pure function (given kindAt). Whether a fall from node `from` straight down, to a node whose feet are `drop` blocks lower, is one the miner takes: within FALL_OK, onto a holding block, not into a liquid.
 * @param {(x: number, y: number, z: number) => number} kindAt @param {{x: number, y: number, z: number}} from @param {number} drop
 * @returns {boolean}
 * @example // fallOk(kindAt, {x: 0, y: 10, z: 0}, 2) is true over a floor of stone at y 7
 */
export function fallOk(kindAt, from, drop) {
  const {x, y, z} = from, landing = y - drop;
  const lands = kindAt(x, landing - 1, z);
  return drop >= 1 && drop <= FALL_OK && (lands === K.SOLID || lands === K.FALL || lands === K.HARD) && !liquid(kindAt(x, landing, z));
}

/**
 * Pure function (given kindAt). The extra walking cost (seconds) of being next to a liquid at a cell: lava beside or above the head is dangerous, water a nuisance.
 * @param {(x: number, y: number, z: number) => number} kindAt @param {number[]} cell
 * @returns {number}
 * @example // a cell with lava on one side: 3 (LAVA_NEAR)
 */
export function hazardCost(kindAt, [x, y, z]) {
  let cost = 0;
  for (const [dx, dz] of DIRS) for (const dy of [0, 1]) {
    const k = kindAt(x + dx, y + dy, z + dz);
    cost += k === K.LAVA ? LAVA_NEAR : k === K.WATER ? WATER_NEAR : 0;
  }
  return cost + (kindAt(x, y + 2, z) === K.LAVA ? LAVA_NEAR : 0);
}
/** Seconds of cost added for each lava / water cell beside a cell: a route keeps clear of lava when it can (not approved by owner). */
const LAVA_NEAR = 3, WATER_NEAR = 0.5;
