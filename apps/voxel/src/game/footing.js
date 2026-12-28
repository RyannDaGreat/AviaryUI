/**
 * Footing: where a wild land creature may stand (owner msg 282: sheep and goats on roofs and on top of the beanstalk). ONE rule for every
 * system that puts a wild creature on the ground (mobs.js randomSpawn and spawnAnimals, animals.js spawnSpot, alive/herds.js comeBack,
 * bestiary/spawner.js) and for the check that takes a stranded one away again (mobs.js update):
 *
 *   - natural floor: a full block of the nature or stone family (grass, dirt, sand, snow, gravel, stone...). Never a built block (planks,
 *     shingles, bricks, plaster, bean leaf, cloud), a slab or a stair. So a roof, the beanstalk and its cloud realm are never ground. The
 *     realm has its own creatures (giants/creatures.js). A thin snow layer counts only when natural ground lies under it (snow on a roof does not).
 *   - open at the top: leaves and trunks above a floor are looked through (a deer under a tree), but a tree top, a vine or a roof is a
 *     leaf or a built block, never the floor.
 *
 * Climbers and fliers are the exception (`PERCHERS`, or a kind that flies): they may stand on built things when they get there by themselves.
 */
import {blocks, ID} from "./blocks.js";

/** Block families (blocks.js `cat`) that are natural ground. */
const NATURAL_CATS = new Set(["nature", "stone"]);
/** Natural floors that are not full cubes: the thin layers of snow that lie on the ground. */
const SNOW_LAYER = /^snow_layer_/;
/** Trunks of trees: looked through on the way down to the floor (leaves have their own flag). */
const TRUNK = /_log$/;
/** Free cells a standing body needs above its floor. */
const HEADROOM = 2;
/** A body standing on a block has its feet this close above the top face: look this far under them for the floor block. */
const FEET_EPS = 0.05;
/** Creatures that climb: they stand on roofs and ledges on purpose, so they are never taken away for it. Fliers (`def.fly`) are the same. */
export const PERCHERS = new Set(["cat", "goat"]);

/**
 * Pure function. Whether a block is ground made by nature: solid, not a liquid, of the nature or stone family (a full cube, or a snow layer).
 *
 * @param {number} id - block id (-1: unloaded)
 * @returns {boolean}
 * @example isNaturalBlockId(ID.grass) // true
 * @example isNaturalBlockId(ID.oak_planks) // false (built)
 * @example isNaturalBlockId(ID.stone_slab) // false (a slab)
 * @example isNaturalBlockId(0) // false (air)
 */
export function isNaturalBlockId(id) {
  const d = blocks[id];
  return id > 0 && d.solid && !d.liquid && NATURAL_CATS.has(d.cat) && (d.shape === "cube" || SNOW_LAYER.test(d.key));
}

/**
 * Query. Whether the block at a cell is natural floor: natural ground, and a snow layer only on natural ground.
 *
 * @param {object} world - getBlock
 * @param {number} x @param {number} y @param {number} z - integer cell
 * @returns {boolean}
 */
export function isNaturalFloor(world, x, y, z) {
  const id = world.getBlock(x, y, z);
  if (!isNaturalBlockId(id)) return false;
  return blocks[id].shape === "cube" || isNaturalFloor(world, x, y - 1, z);
}

/**
 * Pure function. Whether the way down to a floor goes through a block: air, plants and other soft things, leaves, tree trunks.
 *
 * @param {number} id - block id (-1: unloaded)
 * @returns {boolean}
 * @example isSeeThroughId(0) // true
 * @example isSeeThroughId(ID.oak_leaves) // true
 * @example isSeeThroughId(-1) // false
 */
export function isSeeThroughId(id) {
  if (id < 0) return false;
  if (id === 0) return true;
  const d = blocks[id];
  return (!d.solid && !d.liquid) || !!d.leaf || TRUNK.test(d.key);
}

/**
 * Query. The height of the highest block in a column that is not air, a plant, leaves or a trunk: the ground (or a floor, a bridge, water) that things
 * set on the land stand on. `world.topY` counts the crown of a tree, so a lamp post or a walker put at `topY + 1` ends up on top of the tree.
 *
 * @param {object} world - topY, getBlock, minY
 * @param {number} x @param {number} z - integer cell
 * @returns {number} y of the block, or -1 (column not loaded, or nothing but foliage down to the world floor)
 * @example groundTopY(world, 10, 20) // 63 (the grass under an oak whose crown reaches y 71)
 */
export function groundTopY(world, x, z) {
  for (let y = world.topY(x, z); y >= world.minY; y--) if (!isSeeThroughId(world.getBlock(x, y, z))) return y;
  return -1;
}

/** Pure function. Whether a cell holds nothing a body would stand in (air, plants; not solid blocks, liquid or unloaded). @example isFreeId(0) // true @example isFreeId(-1) // false */
const isFreeId = id => id === 0 || (id > 0 && !blocks[id].solid && !blocks[id].liquid);

/**
 * Pure function. Whether a kind may stand on anything (a climber, a flier).
 *
 * @param {string} kind
 * @param {{fly?: boolean}} def - the kind's definition
 * @returns {boolean}
 * @example perches("cat", {}) // true
 * @example perches("sheep", {}) // false
 * @example perches("finch", {fly: true}) // true
 */
export const perches = (kind, def) => !!def.fly || PERCHERS.has(kind);

/**
 * Query. The feet height of a creature standing on natural ground at a column, or null (unloaded, water, a roof, a tree top, a vine, a cloud, or
 * not enough room above the floor). Looks down through leaves, trunks and plants from the highest block.
 *
 * @param {object} world - topY, getBlock, minY
 * @param {number} x @param {number} z - integer cell
 * @returns {number|null}
 */
export function groundCellAt(world, x, z) {
  for (let y = world.topY(x, z); y > world.minY; y--) {
    if (isSeeThroughId(world.getBlock(x, y, z))) continue;
    if (!isNaturalFloor(world, x, y, z)) return null;
    for (let k = 1; k <= HEADROOM; k++) if (!isFreeId(world.getBlock(x, y + k, z))) return null;
    return y + 1;
  }
  return null;
}

/**
 * Query. Whether a body stands on natural floor (a body in the air or in water counts as fine: it is not standing; an unloaded cell too).
 *
 * @param {object} world
 * @param {{x: number, y: number, z: number, onGround: boolean}} body - feet position
 * @returns {boolean}
 */
export function standsOnNatural(world, body) {
  if (!body.onGround) return true;
  const x = Math.floor(body.x), y = Math.floor(body.y - FEET_EPS), z = Math.floor(body.z);
  return world.getBlock(x, y, z) < 0 || isNaturalFloor(world, x, y, z);
}
