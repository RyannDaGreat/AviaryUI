/**
 * Right-click uses of biomes2 blocks, called from interact.js `use` before the ordinary block uses.
 * - Locks (`lock_brass`, `lock_regent`): the matching key in hand opens the whole connected lock (every touching lock block of the same
 *   kind), the key is used up. Without it the lock says what it needs.
 * - Seals (`seal_keep`, `seal_spore`, `seal_geode`): hold a boss; they say so.
 */
import {blocks} from "../blocks.js";

/** Which key opens which lock block. */
const KEY_FOR = {lock_brass: "brass_key", lock_regent: "regent_key"};
/** Words for each lock when the key is missing. */
const NEEDS = {lock_brass: "A brass lock. It wants a brass key.", lock_regent: "A lock with a crown cut into it. It wants the regent key."};
/** The seals and what they say. */
const SEALS = {seal_keep: "A seal in the floor, still warm. Something sleeps above it.", seal_spore: "A seal pulsing under the moss. Something sleeps above it.", seal_geode: "A seal under the crystals. Something sleeps above it.", seal_spent: "A burnt out seal."};
/** Directions to the six neighbours of a block, for the flood fill of a lock. */
const NEIGHBOURS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * Query. Every block of the connected lock (same id, touching faces) around a start block.
 * No limit is set on the count: a lock fills a doorway, so the fill ends at the doorway's edge.
 */
function lockCells(world, x, y, z, id) {
  const seen = new Set([`${x},${y},${z}`]), todo = [[x, y, z]], cells = [];
  while (todo.length) {
    const c = todo.pop();
    cells.push(c);
    for (const [dx, dy, dz] of NEIGHBOURS) {
      const n = [c[0] + dx, c[1] + dy, c[2] + dz], key = n.join(",");
      if (!seen.has(key) && world.getBlock(...n) === id) { seen.add(key); todo.push(n); }
    }
  }
  return cells;
}

/**
 * Command. Uses the aimed block when it is one of ours. Returns true when it was handled.
 *
 * @param {object} g - the game
 * @param {{x: number, y: number, z: number, id: number}} t - aimed block
 * @param {object|undefined} held - held stack ({key})
 */
export function useKeepBlock(g, t, held) {
  const key = blocks[t.id].key;
  if (SEALS[key]) { g.say(SEALS[key]); return true; }
  const need = KEY_FOR[key];
  if (!need) return false;
  if (held?.key !== need) { g.say(NEEDS[key]); g.sound("clank", t.x, t.y, t.z); return true; }
  for (const [x, y, z] of lockCells(g.world, t.x, t.y, t.z, t.id)) g.world.setBlock(x, y, z, 0);
  if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
  g.sound("door_open", t.x, t.y, t.z); g.sound("foe_chain", t.x, t.y, t.z);
  g.say("The lock turns and the way opens");
  return true;
}
