/**
 * Block work: the rules of what happens to the world when somebody breaks a block, places one, tills soil, plants a seed or waters a field, with no
 * player, no screen and no sound in them. The player (interact.js, gaps/handtools, gaps/larder) and every actor (actor/actor.js: the Frontier's
 * villagers) call these same functions, so a block is broken, placed, tilled and planted ONE way. Nothing here knows who does it: the caller gives
 * the world's readers and writers and gets back what to do or the reason it cannot be done.
 *
 * A "hit" is what the player's aim finds: {x, y, z, id, nx, ny, nz}: the block aimed at and the face (unit normal) of it that was hit (world.raycast).
 * A "held" is an item definition (items.js), not a stack.
 */
import {blocks, ID, placedId, facingOfYaw, FACING_NAMES} from "./blocks.js";
import {items, ITEM} from "./items.js";
import {MAX_Y} from "./constants.js";
import {tillsTo} from "./gaps/handtools/rules.js";
import {SOIL_KEYS, WATER_RADIUS, canPlantOn, roomForSeed, wateredPatch, ripenDelay} from "./gaps/larder/rules.js";
import {pickDrop} from "./deep/biomes/brushing.js";
import {isLogDef} from "./nature/felling.js";

/** Break time = hardness * BREAK_BASE / tool speed; without the right tier the block takes this many times longer and drops nothing. */
const BREAK_BASE = 1.5, WEAK_TOOL_SLOWDOWN = 3.3, MIN_BREAK = 0.05;
/** A block with `cutBy` (silk: "weapon") is cut this many times faster by an item of that kind: a sword slices a web. */
const CUT_SPEED = 5;
/** Chance a broken leaf block of a species that has a sapling drops it. */
const LEAF_SAPLING_CHANCE = 0.06;
/** Chances a broken leaf block drops a seedling and a stick. */
const LEAF_SEEDLING_CHANCE = 0.08, LEAF_STICK_CHANCE = 0.1;
/** How far (blocks) a player reaches to break and place, by mode; an actor reaches as far as a survival player. */
export const REACH = {survival: 5, creative: 7.5};
/** Slots of a chest, crate or other container block. */
export const CONTAINER_SLOTS = 27;
/** The problem named when a block has no room to go in a cell (the player hears an error sound for it). */
export const NO_ROOM = "No room there";
/** What is said when a block of a placing kind (the `place` field of its definition) is aimed at a face it cannot go on. */
const ATTACH_REASON = {torch: "goes on the floor or a wall, not under things", ladder: "goes on the side of a wall", door: "cannot go there", hang: "hangs from the underside of a block"};
/** Height above the block's floor (blocks) a drop appears at, for a leaf and for any other block (the middle of the cell, a little low). */
const LEAF_DROP_HEIGHT = 0.5, BLOCK_DROP_HEIGHT = 0.4;
/** Blocks sideways and up (from the feet) a crafting station counts as near: the player's own reach for stations. */
const STATION_REACH = 4, STATION_DOWN = 2, STATION_UP = 3;

/**
 * Pure function. Seconds to break a block with an item and whether it drops.
 *
 * @param {object} def - block definition
 * @param {object|null} held - item definition in hand, or null for a bare hand
 * @returns {{time: number, harvest: boolean}}
 *
 * @example breakTime(blocks[ID.stone], null) // {time: 2.25, harvest: true}
 * @example breakTime(blocks[ID.stone], items[ITEM.copper_pickaxe]) // {time: 0.45, harvest: true}
 * @example breakTime(blocks[ID.dirt], items[ITEM.wood_spade]) // {time: 0.75, harvest: true}
 */
export function breakTime(def, held) {
  const effective = held && held.kind === "tool" && (held.tool === def.tool || def.tool === "any");
  const strong = def.toolOnly ? !!effective : !def.tier || (held && held.kind === "tool" && held.tool === "pick" && held.tier >= def.tier); // `toolOnly`: only its own tool lifts it whole (a Buried Fossil and the Dig Brush)
  const speed = effective ? held.speed : def.cutBy && held?.kind === def.cutBy ? CUT_SPEED : 1;
  return {time: Math.max(MIN_BREAK, def.hardness * BREAK_BASE / speed * (strong ? 1 : WEAK_TOOL_SLOWDOWN)), harvest: strong};
}

/**
 * Pure function. Whether breaking a block with an item may fell a tree: a standing log broken with an axe (a tool of kind `axe`). The one rule for the player (interact.js) and every actor
 * (actor/actor.js); what then falls is worked out by nature/felling.js and played by nature/fellrun.js. Without an axe a log is only a block that breaks.
 *
 * @param {object} def - the block definition that was broken
 * @param {object|null} held - item definition in hand
 * @returns {boolean}
 *
 * @example fellsOnBreak(blocks[ID.oak_log], items[ITEM.iron_hatchet]) // true
 * @example fellsOnBreak(blocks[ID.oak_log], null) // false (bare hands)
 * @example fellsOnBreak(blocks[ID.stone], items[ITEM.iron_hatchet]) // false
 */
export const fellsOnBreak = (def, held) => held?.kind === "tool" && held.tool === "axe" && isLogDef(def);

/**
 * Pure function (given its `roll`). What a broken block drops: item key, count and height above the cell's floor of each stack.
 *
 * @param {object} def - block definition
 * @param {boolean} harvest - false when the tool was too weak (nothing drops)
 * @param {() => number} roll - random numbers, 0 up to (not including) 1 (the game passes Math.random, a test a fixed list)
 * @returns {Array<{key: string, n: number, dy: number}>}
 *
 * @example dropsOfBlock(blocks[ID.stone], true, () => 0.5) // [{key: "rubble", n: 1, dy: 0.4}]
 * @example dropsOfBlock(blocks[ID.stone], false, () => 0.5) // []
 */
export function dropsOfBlock(def, harvest, roll) {
  if (!harvest) return [];
  const stack = (key, n, dy) => ({key, n, dy});
  if (def.leaf) {
    const out = [];
    if (roll() < LEAF_SEEDLING_CHANCE) out.push(stack("seedling", 1, LEAF_DROP_HEIGHT));
    if (roll() < LEAF_STICK_CHANCE) out.push(stack("stick", 1, LEAF_DROP_HEIGHT));
    if (def.sapling && roll() < LEAF_SAPLING_CHANCE) out.push(stack(def.sapling, 1, LEAF_DROP_HEIGHT));
    if (def.leafDrop && roll() < def.leafDrop[1]) out.push(stack(def.leafDrop[0], 1, LEAF_DROP_HEIGHT));
    return out;
  }
  if (def.drop === null || (def.liquid && !def.pickable)) return [];
  if (def.dropTable) { const d = pickDrop(def.dropTable, roll(), roll()); return [stack(d.key, d.n, BLOCK_DROP_HEIGHT)]; } // a table of finds (a Buried Fossil: deep/biomes/brushing.js)
  const out = [];
  if (def.bonusDrop && roll() < def.bonusDrop[1]) out.push(stack(def.bonusDrop[0], 1, BLOCK_DROP_HEIGHT)); // a second, rarer drop (gravel: flint)
  const key = def.drop ?? def.item;
  if (ITEM[key] === undefined || roll() > (def.dropChance ?? 1)) return out;
  const lo = def.dropMin ?? 1, hi = def.dropMax ?? lo;
  out.push(stack(key, lo + Math.floor(roll() * (hi - lo + 1)), BLOCK_DROP_HEIGHT));
  return out;
}

/**
 * Pure function. The block id a broken block leaves in its cell: a waterlogged block leaves its water, a fruit its bud (`regrows`), a cracked leaf block
 * its open half (`leaves`), everything else air.
 *
 * @example leftBehind(blocks[ID.stone], true) // 0
 * @example leftBehind(blocks[ID["oak_planks_slab~wet"]], true) // ID.water_8
 */
export const leftBehind = (def, harvest) => def.regrows ? ID[def.regrows] : def.wet ? ID.water_8 : def.leaves && harvest ? ID[def.leaves] : 0;

/**
 * Command. Throws the contents of a broken container out as drops, at the middle of its cell.
 *
 * @param {{spawn: (stack: object, at: number[]) => void}} drops
 * @param {Array<object|null>} slots - the container's slots (not changed: the caller empties them)
 */
export function spillSlots(drops, slots, x, y, z) {
  for (const s of slots) if (s) drops.spawn(s, [x + 0.5, y + 0.5, z + 0.5]);
}

/**
 * Pure function (given its reader). The crafting stations within reach of a spot: the `station` fields of the blocks round it.
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {number[]} at - [x, y, z] feet position
 * @returns {Set<string>}
 *
 * @example stationsNear((x, y, z) => ID.workbench, [0, 0, 0]) // Set {"bench"}
 */
export function stationsNear(getBlock, [x, y, z]) {
  const set = new Set(), px = Math.floor(x), py = Math.floor(y), pz = Math.floor(z);
  for (let by = py - STATION_DOWN; by <= py + STATION_UP; by++) for (let bz = pz - STATION_REACH; bz <= pz + STATION_REACH; bz++) for (let bx = px - STATION_REACH; bx <= px + STATION_REACH; bx++) {
    const id = getBlock(bx, by, bz);
    if (id > 0 && blocks[id].station) set.add(blocks[id].station);
  }
  return set;
}

/**
 * Query. Whether a block may go in a cell: the cell is loaded, inside the world, free (air or replaceable) and, for a solid block, nobody stands in it.
 *
 * @param {number} id - the block id to place
 * @param {object} world - {getBlock(x, y, z), minY}
 * @param {(box: number[]) => boolean} occupied - whether a body overlaps the box [x0, y0, z0, x1, y1, z1]
 */
export function canPlace(id, x, y, z, world, occupied) {
  const here = world.getBlock(x, y, z);
  if (here < 0 || y < world.minY || y >= MAX_Y) return false;
  if (here !== 0 && !blocks[here].replaceable) return false;
  return !(blocks[id].solid && occupied([x, y, z, x + 1, y + 1, z + 1]));
}

/**
 * Query. Where a block item goes when it is used on a face, and which block it becomes: a replaceable block (grass) is replaced, else the cell in front of the
 * face; the block id follows the face and the way the placer looks (`placedId`: torches, ladders, stairs, logs); placed into a water source it is waterlogged.
 *
 * @param {object} held - block item definition (`held.block`)
 * @param {{x: number, y: number, z: number, id: number, nx: number, ny: number, nz: number}} hit
 * @param {number} yaw - the way the placer looks, radians
 * @param {object} world - {getBlock, minY}
 * @param {(box: number[]) => boolean} occupied
 * @returns {{x: number, y: number, z: number, id: number, name: string}|{problem: string}}
 */
export function resolvePlacement(held, hit, yaw, world, occupied) {
  const def = blocks[held.block], target = blocks[hit.id];
  const into = target.replaceable && !target.liquid;
  const x = into ? hit.x : hit.x + hit.nx, y = into ? hit.y : hit.y + hit.ny, z = into ? hit.z : hit.z + hit.nz;
  let id = placedId(def, into ? {nx: 0, ny: 1, nz: 0, fy: 0} : hit, facingOfYaw(yaw));
  const here = world.getBlock(x, y, z);
  if (id && blocks[id].wetId && here > 0 && blocks[here].liquid === "water" && blocks[here].level === 8) id = blocks[id].wetId; // placed into a water source: waterlogged
  if (id === null || id === undefined) return {problem: `${def.name} ${ATTACH_REASON[def.place] ?? "cannot go on that face"}`};
  if (!canPlace(id, x, y, z, world, occupied)) return {problem: NO_ROOM};
  return {x, y, z, id, name: def.name};
}

/**
 * Command. Puts a resolved placement into the world through the simulation (`sim.set`: neighbours are told, crops and water start) and takes it back out when
 * the block needs something to stand on and has none.
 *
 * @param {object} sim - the game's Sim
 * @param {{x: number, y: number, z: number, id: number, name: string}} p - from `resolvePlacement` (`name` is the held block's name, for the words)
 * @param {() => boolean} [between] - runs after the block is set; true means somebody else took over (a ship's keel becomes a shuttle)
 * @returns {{handled?: true, problem?: string}}
 */
export function commitPlacement(sim, {x, y, z, id, name}, between = () => false) {
  sim.set(x, y, z, id);
  if (between()) return {handled: true};
  if (!sim.supported(x, y, z, blocks[id]) && blocks[id].attached) {
    sim.set(x, y, z, 0);
    return {problem: `${name} needs something to ${blocks[id].attached === "wall" ? "stand against" : "rest on"}`};
  }
  return {};
}

/**
 * Command. A hoe turns grass or dirt with nothing above it into crop soil. Returns whether it did.
 *
 * @param {object} sim
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number, id: number}} t - the block aimed at
 */
export function tillCell(sim, getBlock, t) {
  if (!tillsTo(blocks[t.id].key, getBlock(t.x, t.y + 1, t.z) === 0)) return false;
  sim.set(t.x, t.y, t.z, ID.tilled);
  return true;
}

/** Items that are sown as grain in the real rules (Frontier worlds): the item key -> the sprout block key. Grain is seed (farm2; not approved by the owner). */
const GRAIN_IS_SEED = {wheat: "crop_wheat_sprout"};

/**
 * Pure function. The sprout block key an item in hand plants, or undefined when it is not sown. A seed or root has its own `crop`; under the real rules (`real`) a grain item is sown too.
 *
 * @param {{key: string, crop?: string}} held - item definition
 * @param {boolean} [real] - whether the world runs the real rules (farm/numbers.js WORLD_RULES)
 * @returns {string|undefined}
 *
 * @example cropOf({key: "wheat_seeds", crop: "crop_wheat_sprout"}) // "crop_wheat_sprout"
 * @example cropOf({key: "wheat"}, true) // "crop_wheat_sprout" (grain is seed in the Frontier)
 * @example cropOf({key: "wheat"}, false) // undefined
 */
export const cropOf = (held, real = false) => held.crop ?? (real ? GRAIN_IS_SEED[held.key] : undefined);

/**
 * Query. The sprout block id a seed or root plants on the block aimed at, or 0 when it cannot go there (not crop soil, or no room above).
 *
 * @param {object} held - item definition with `crop` (the sprout block key), or a grain item under the real rules
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number, id: number}} t
 * @param {boolean} [real] - whether the world runs the real rules (grain is seed)
 */
export function sproutFor(held, getBlock, t, real = false) {
  const above = getBlock(t.x, t.y + 1, t.z);
  const crop = cropOf(held, real);
  return !crop || above < 0 || !canPlantOn(blocks[t.id].key, roomForSeed(above === 0 ? null : blocks[above])) ? 0 : ID[crop];
}

/**
 * Command. Wets one dry soil cell and hurries the crop standing on it (its next stage is queued again at the wet pace). Returns whether the cell was dry soil.
 *
 * @param {object} sim
 * @param {(x: number, y: number, z: number) => number} getBlock
 */
export function wetCell(sim, getBlock, x, y, z) {
  if (getBlock(x, y, z) !== ID.tilled) return false;
  sim.set(x, y, z, ID.tilled_wet);
  const cropId = getBlock(x, y + 1, z), crop = cropId > 0 ? blocks[cropId] : null;
  if (crop?.ripens) sim.schedule(x, y + 1, z, ripenDelay(crop, "tilled_wet", Math.random()), "grow");
  return true;
}

/**
 * Command. The watering can on crop soil (or on a crop): wets the patch round it. Returns null when the aimed block is not soil or a crop on soil, else
 * {wetted: how many soil cells were dry and are wet now, soilY: the soil layer}.
 *
 * @param {object} sim
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number, id: number}} t
 */
export function waterPatch(sim, getBlock, t) {
  const soilY = SOIL_KEYS.includes(blocks[t.id].key) ? t.y : t.y - 1; // aimed at a crop: the soil under it
  if (!SOIL_KEYS.includes(blocks[getBlock(t.x, soilY, t.z)]?.key)) return null;
  return {wetted: wateredPatch(WATER_RADIUS).filter(([dx, dz]) => wetCell(sim, getBlock, t.x + dx, soilY, t.z + dz)).length, soilY};
}

/**
 * Near-pure function (reads the world through `canPlaceAt`). Where the water or lava of a filled pail goes when poured on a block, and what is written there:
 * a slab, stair, fence or pane aimed at is waterlogged (water only), else the liquid fills the cell it replaces or the one in front of the face (a full source,
 * `water_8` or `lava_8`) when a liquid fits there. Returns null when it cannot be poured there (the player's pour does nothing then).
 *
 * @param {"water"|"lava"} fluid
 * @param {{x: number, y: number, z: number, id: number, nx: number, ny: number, nz: number}} t - the block aimed at and the face
 * @param {(id: number, x: number, y: number, z: number) => boolean} canPlaceAt - `canPlace` bound to a world and its bodies
 * @returns {{x: number, y: number, z: number, id: number}|null}
 *
 * @example pourPail("water", {x: 1, y: 0, z: 1, id: ID.stone, nx: 0, ny: 1, nz: 0}, () => true) // {x: 1, y: 1, z: 1, id: ID.water_8}
 */
export function pourPail(fluid, t, canPlaceAt) {
  if (fluid === "water" && blocks[t.id].wetId) return {x: t.x, y: t.y, z: t.z, id: blocks[t.id].wetId};
  const into = blocks[t.id].replaceable && !blocks[t.id].liquid;
  const x = into ? t.x : t.x + t.nx, y = into ? t.y : t.y + t.ny, z = into ? t.z : t.z + t.nz;
  return canPlaceAt(ID.water_8, x, y, z) ? {x, y, z, id: ID[`${fluid}_8`]} : null;
}

/**
 * Pure function. What an empty pail takes from the liquid block it is aimed at: only a full block of water or lava (level 8); a waterlogged block leaves the
 * dry block behind, a source leaves air. Returns null otherwise (the player is told "Aim at a full block of water or lava").
 *
 * @param {{x: number, y: number, z: number, id: number}} hit - the block aimed at (the raycast that sees liquids)
 * @returns {{x: number, y: number, z: number, leaves: number, fluid: "water"|"lava"}|null} `leaves` is the block id left in the cell
 *
 * @example scoopPail({x: 1, y: 0, z: 1, id: ID.water_8}) // {x: 1, y: 0, z: 1, leaves: 0, fluid: "water"}
 * @example scoopPail({x: 1, y: 0, z: 1, id: ID.stone}) // null
 */
export function scoopPail(hit) {
  const def = blocks[hit.id];
  if (!def.liquid || def.level < 8) return null;
  return {x: hit.x, y: hit.y, z: hit.z, leaves: def.wet ? def.dryId : 0, fluid: def.liquid};
}

/**
 * Query. The writes that open or close a single-block door (`shape: "door"`) and the door blocks stacked on it of the same facing and state: every block of the door flips together.
 * Returns [] when the aimed block is not such a door. (A multi-cell door or gate is the multiblock manager's: multiblock/manager.js.)
 *
 * @param {(x: number, y: number, z: number) => number} getBlock
 * @param {{x: number, y: number, z: number, id: number}} t - the aimed block
 * @returns {Array<[number, number, number, number]>} [x, y, z, new id]
 */
export function doorFlips(getBlock, t) {
  const def = blocks[t.id];
  if (def.shape !== "door") return [];
  const name = FACING_NAMES[def.facing], to = ID[def.open ? `door_${name}` : `door_open_${name}`];
  const same = y => { const d = blocks[getBlock(t.x, y, t.z)]; return d && d.shape === "door" && d.facing === def.facing && d.open === def.open; };
  const writes = [];
  for (const step of [1, -1]) for (let y = t.y + step; same(y); y += step) writes.push([t.x, y, t.z, to]);
  writes.push([t.x, t.y, t.z, to]);
  return writes;
}
