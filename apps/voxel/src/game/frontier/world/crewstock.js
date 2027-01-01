/**
 * The materials of a building site as real game items (the builders' crews, crew.js): which item makes a block, how many of each a list of blocks needs, how a site chest is stocked with them by the game's inventory
 * rules (stack sizes and the chest's 27 slots), and how many more of an item a pack can take. No world, no three.js: runs in node.
 *
 * Glossary: op = [x, y, z, id, take] one block of a job (take = the block is to be removed, not set); need = a Map item key -> how many; chest = the site chest, 27 slots (inventory.js inventoryOver).
 */
import {blocks} from "../../blocks.js";
import {ITEM, items} from "../../items.js";
import {inventoryOver, maxStack} from "../../inventory.js";
import {multiblockInfo, partsOf} from "../../multiblock/define.js";
import "../../summon/register.js"; // registers the items of beds, doors and other constructs (after the spawn eggs): without it no item makes a bed (the game loads it itself; a test or a headless town does not)

/**
 * Pure function. The item that is placed to make a block: the block's own item key (a stair facing east and the stair facing north are one item; the aim and the way of looking choose which comes out).
 * Null when no item makes it (liquids, blocks only the world makes).
 * @param {number} id - block id @returns {string|null}
 * @example itemKeyOfBlock(89) // "oak_planks"
 * @example itemKeyOfBlock(91) // "oak_planks_slab" (the top half slab comes from the same item as the bottom half)
 */
export function itemKeyOfBlock(id) {
  const key = blocks[id]?.item;
  return key !== undefined && ITEM[key] !== undefined && items[ITEM[key]].kind === "block" ? key : null;
}

/**
 * Pure function. What a list of ops needs to be set: item key -> count (ops to take out need nothing). Ops no item makes are listed apart.
 * @param {number[][]} ops - [x, y, z, id, take]
 * @returns {{need: Map<string, number>, unmade: number[][]}}
 * @example needOf([[0, 40, 0, 89], [1, 40, 0, 89], [2, 40, 0, 89, 1]]).need.get("oak_planks") // 2
 */
export function needOf(ops) {
  const need = new Map(), unmade = [];
  for (const op of itemOps(ops)) {
    if (op[4]) continue;
    const key = itemKeyOfBlock(op[3]);
    if (key === null) unmade.push(op); else need.set(key, (need.get(key) ?? 0) + 1);
  }
  return {need, unmade};
}

/**
 * Command. Fills a chest's slots with as much of a need as the game's inventory rules let it hold (stacks of the item's own size, 27 slots), counting what the chest already holds: it adds only what is missing.
 * Changes `slots`. @param {Array<object|null>} slots - the chest's slots @param {Map<string, number>} need @returns {Map<string, number>} what did not fit
 * @example (() => { const s = Array(27).fill(null); fillChest(s, new Map([["oak_planks", 100]])); return s[0].n + s[1].n; })() // 100
 */
export function fillChest(slots, need) {
  const chest = inventoryOver(slots), left = new Map();
  for (const [key, n] of need) {
    const missing = n - chest.count(key), over = missing > 0 ? chest.add(ITEM[key], missing) : 0;
    if (over > 0) left.set(key, over);
  }
  return left;
}

/**
 * Query. The longest start of a list of ops (to be set) whose items a pack can hold all together, by the game's inventory rules (stack sizes, slots of the pack). The pack is not changed.
 * @param {{slots: Array<object|null>}} inv @param {number[][]} ops @returns {number[][]}
 * @example fitting({slots: Array(36).fill(null)}, [[0, 40, 0, 89], [1, 40, 0, 89]]).length // 2
 * @example fitting({slots: [{id: ITEM.dirt, n: 1}]}, [[0, 40, 0, 89], [1, 40, 0, 89]]).length // 0 (the pack's one slot holds dirt: the planks do not fit)
 */
export function fitting(inv, ops) {
  const probe = inventoryOver(inv.slots.map(s => s && {...s}));
  let n = 0;
  const costs = new Set(itemOps(ops));
  for (const op of ops) { if (costs.has(op) && probe.add(ITEM[itemKeyOfBlock(op[3])], 1) > 0) break; n++; }
  return ops.slice(0, n);
}

/**
 * Pure function. How many more of an item a pack can take: the room in its partly filled stacks of it plus a full stack for every empty slot.
 * @param {{slots: Array<object|null>}} inv @param {string} key @returns {number}
 * @example roomFor({slots: [null, {id: ITEM.oak_planks, n: 60}]}, "oak_planks") // 68
 */
export function roomFor(inv, key) {
  const id = ITEM[key], max = maxStack(id);
  return inv.slots.reduce((sum, s) => sum + (!s ? max : s.id === id ? max - s.n : 0), 0);
}

/**
 * Pure function. Where the placement of the construct (a bed, a door, a wardrobe) that a part block belongs to has its cell (0, 0, 0), given the cell the part is wanted in: a construct is placed once, from one
 * cell, and fills every part's cell (the multiblock manager). Null for a block that is not a part of a construct.
 * @param {number} id - block id @param {number[]} cell - [x, y, z] where the part stands @returns {{kind: string, origin: number[]}|null} kind: the multiblock kind key
 * @example originOf(blocks.findIndex(b => b?.key === "bed_yellow:0.0.1:0:0"), [10, 41, 20]).origin // the cell the Yellow Bed's item is placed from (the other part is beside it)
 */
export function originOf(id, cell) {
  const info = multiblockInfo(id);
  if (!info) return null;
  const part = partsOf(info.kind, 0, 0, 0, info.facing, info.variant, info.open).find(p => p[3] === id);
  return part ? {kind: info.kind, origin: [cell[0] - part[0], cell[1] - part[1], cell[2] - part[2]]} : null;
}

/**
 * Pure function. The ops that each cost one item: a plain block is one item; a construct's parts are one item between them (the first op of each construct counts, the other parts are filled by it).
 * @param {number[][]} ops @returns {number[][]}
 * @example itemOps([[0, 40, 0, 89], [1, 40, 0, 89]]).length // 2
 */
export function itemOps(ops) {
  const seen = new Set();
  return ops.filter(op => {
    if (op[4]) return false;
    const c = originOf(op[3], op);
    if (!c) return true;
    const key = `${c.kind}@${c.origin}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
