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
    if (from.tap && done > 0) from.tap(s.id, -done, from.place);
    if (s.n <= 0) from.slots[i] = null;
    if (left > 0) break; // the receiver is full
  }
  return moved;
}

/**
 * Command. Takes up to `n` items that match `spec` out of an inventory and returns them as stacks (each keeps its durability); the inventory shrinks. A trade takes both sides' goods
 * out first and puts them in after, so each side can reuse the slot it just emptied.
 *
 * @param {import("../inventory.js").Inventory} inv
 * @param {string} spec - item key or "#tag"
 * @param {number} n
 * @returns {Array<{id: number, n: number, dur?: number}>}
 *
 * @example takeStacks(pack, "copper_coin", 7) // [{id: 301, n: 7}] (the pack has 7 fewer coins)
 */
export function takeStacks(inv, spec, n) {
  const out = [];
  let taken = 0;
  for (let i = 0; i < inv.slots.length && taken < n; i++) {
    const s = inv.slots[i];
    if (!s || !inv.matches(s.id, spec)) continue;
    const take = Math.min(s.n, n - taken);
    out.push({id: s.id, n: take, dur: s.dur}); taken += take;
    s.n -= take;
    if (inv.tap) inv.tap(s.id, -take, inv.place);
    if (s.n <= 0) inv.slots[i] = null;
  }
  return out;
}

/**
 * Command. Puts stacks into an inventory; returns how many items did not fit.
 *
 * @param {import("../inventory.js").Inventory} inv
 * @param {Array<{id: number, n: number, dur?: number}>} stacks
 * @returns {number}
 *
 * @example putStacks(pack, [{id: 301, n: 7}]) // 0 when there is room
 */
export const putStacks = (inv, stacks) => stacks.reduce((left, s) => left + inv.add(s.id, s.n, s.dur), 0);

/**
 * Command. Runs `fn` with every pack in `invs` told that its changes happen at `place` (inventory.js `tap` gets it as the third argument), then puts the old place back. Mutates the packs while it runs.
 *
 * @param {Array<import("../inventory.js").Inventory>} invs
 * @param {string|object} place - a name (e.g. "work", "store") or an object like {give: personId}
 * @param {() => any} fn
 * @returns {any} what fn returns
 *
 * @example withPlace([pack], "work", () => collectDrops()) // the pack tap hears "work" for each item picked up
 */
export function withPlace(invs, place, fn) {
  const old = invs.map(i => i.place);
  invs.forEach(i => { i.place = place; });
  try { return fn(); } finally { invs.forEach((i, k) => { i.place = old[k]; }); }
}
