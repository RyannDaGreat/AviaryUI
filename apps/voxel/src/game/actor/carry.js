/**
 * Moving items between two inventories (a pack and a chest are both `Inventory`, inventory.js `inventoryOver`), keeping each stack's durability.
 */

/**
 * Command. Moves up to `n` items that match `spec` from one inventory to another, slot by slot, as far as the receiver has room. Changes both.
 *
 * @param {import("../inventory.js").Inventory} from
 * @param {import("../inventory.js").Inventory} to
 * @param {string} spec - item key or "#tag"
 * @param {number} n
 * @returns {number} how many moved
 *
 * @example moveItems(chest, pack, "wheat", 5) // 5 when the chest holds 5 or more and the pack has room
 */
export function moveItems(from, to, spec, n) {
  let moved = 0;
  for (let i = 0; i < from.slots.length && moved < n; i++) {
    const s = from.slots[i];
    if (!s || !from.matches(s.id, spec)) continue;
    const take = Math.min(s.n, n - moved), left = to.add(s.id, take, s.dur), done = take - left;
    s.n -= done; moved += done;
    if (s.n <= 0) from.slots[i] = null;
    if (left > 0) break; // the receiver is full
  }
  return moved;
}
