/**
 * Inventory: 50 slots (0-9 the hotbar, 10-49 the pack), stacking, and helpers the UI and crafting use. DOM-free.
 * A slot is null or {id: itemKey, n: count}. Item data comes from data/items.js.
 */
import {ITEM} from "../data/items.js";

export const HOTBAR_SLOTS = 10;
export const PACK_SLOTS = 40;
export const SLOT_COUNT = HOTBAR_SLOTS + PACK_SLOTS;
const STACK_BY_KIND = {potion: 30, food: 30, pick: 1, axe: 1, hammer: 1, sword: 1, spear: 1, spinner: 1, boomerang: 1, bow: 1, gun: 1, staff: 1, tome: 1, summon: 1, armor: 1, accessory: 1, hook: 1, wings: 1, bag: 99, thrown: 999};
const DEFAULT_STACK = 999;

/** Query. Item definition for a key; throws for unknown keys so typos fail loudly. */
export function itemDef(key) {
  const d = ITEM[key];
  if (!d) throw new Error(`unknown item "${key}"`);
  return d;
}

/** Query. Max stack size of an item. @example stackSize("dirt") // 999 */
export function stackSize(key) {
  const d = itemDef(key);
  return d.stack ?? STACK_BY_KIND[d.kind] ?? DEFAULT_STACK;
}

export class Inventory {
  /** @param {number} [size] */
  constructor(size = SLOT_COUNT) {
    this.slots = Array.from({length: size}, () => null);
  }

  /** Query. Total count of an item over all slots. */
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.n; return n; }

  /** Query. Does the inventory hold at least n of the item? */
  has(id, n = 1) { return this.count(id) >= n; }

  /** Query. Room for n more of an item? */
  canFit(id, n = 1) {
    const max = stackSize(id);
    let room = 0;
    for (const s of this.slots) { if (!s) room += max; else if (s.id === id) room += max - s.n; if (room >= n) return true; }
    return false;
  }

  /**
   * Command. Add items: fill existing stacks first, then the first empty slots (hotbar first).
   *
   * @returns {number} how many could NOT be added (0 when everything fit)
   */
  add(id, n = 1) {
    const max = stackSize(id);
    for (const s of this.slots) {
      if (n <= 0) break;
      if (s && s.id === id && s.n < max) { const t = Math.min(n, max - s.n); s.n += t; n -= t; }
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (this.slots[i] === null) { const t = Math.min(n, max); this.slots[i] = {id, n: t}; n -= t; }
    }
    return n;
  }

  /** Command. Remove n of an item (last slots first, so the hotbar keeps its stacks). Returns true if all n were removed; removes nothing otherwise. */
  remove(id, n = 1) {
    if (this.count(id) < n) return false;
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (!s || s.id !== id) continue;
      const t = Math.min(n, s.n);
      s.n -= t; n -= t;
      if (s.n === 0) this.slots[i] = null;
    }
    return true;
  }

  /** Command. Take one from a slot index; empties the slot at zero. Returns the item id or null. */
  takeOne(i) {
    const s = this.slots[i];
    if (!s) return null;
    s.n--;
    if (s.n <= 0) this.slots[i] = null;
    return s.id;
  }

  /**
   * Command. Click-style move between two slot holders: puts what is in `from` into `to`, merging stacks of the same item, else swapping.
   * `slotsFrom` and `slotsTo` are arrays (may be the same array or different ones, e.g. pack and chest); fromIndex/toIndex index them.
   */
  static transfer(slotsFrom, fromIndex, slotsTo, toIndex) {
    const a = slotsFrom[fromIndex], b = slotsTo[toIndex];
    if (!a) return;
    if (b && b.id === a.id) {
      const room = stackSize(a.id) - b.n, t = Math.min(room, a.n);
      b.n += t; a.n -= t;
      if (a.n === 0) slotsFrom[fromIndex] = null;
      return;
    }
    slotsFrom[fromIndex] = b ?? null;
    slotsTo[toIndex] = a;
  }

  /** Query. Plain JSON-safe copy of the slots. */
  toJSON() { return this.slots.map(s => (s ? {id: s.id, n: s.n} : null)); }

  /** Command. Replace the slots from saved data, dropping items whose key no longer exists (reported through the return value). */
  load(data) {
    const dropped = [];
    this.slots = Array.from({length: this.slots.length}, (_, i) => {
      const s = data[i];
      if (!s) return null;
      if (!ITEM[s.id]) { dropped.push(s.id); return null; }
      return {id: s.id, n: s.n};
    });
    return dropped;
  }
}
