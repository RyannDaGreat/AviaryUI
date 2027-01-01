/**
 * Inventory: 9 hotbar slots + 27 pack slots + armour, stack rules, tool wear, recipes against the pack.
 * A stack is {id, n, dur?} (dur only for tools and guns). Empty slots are null.
 */
import {items, ITEM, matchesTag, recipes} from "./items.js";
import {ARMOR_SLOTS, ARMOR_SAVE_ORDER, wornEffects} from "./armor/catalog.js";
import {arrangeSlots} from "./packsort.js";

export const HOTBAR_SLOTS = 9;
export const PACK_SLOTS = 27;
export const TOTAL_SLOTS = HOTBAR_SLOTS + PACK_SLOTS;
/** Slots in a row of the pack as the dialog draws it (the same as the hotbar's row). */
export const PACK_COLUMNS = HOTBAR_SLOTS;
/** Armour slots in the order the Pack shows them (armor/catalog.js). */
export {ARMOR_SLOTS};

/** Pure function. A fresh stack of an item, with full durability for tools. @example newStack(ITEM.stone, 5).n // 5 */
export function newStack(id, n = 1) {
  const d = items[id];
  return d.dur ? {id, n, dur: d.dur} : {id, n};
}

/** Pure function. Max stack size of an item id. @example maxStack(ITEM.wooden_pickaxe) // 1 */
export const maxStack = id => items[id].stack;

export class Inventory {
  constructor() {
    /** @type {Array<{id:number,n:number,dur?:number}|null>} */
    this.slots = Array(TOTAL_SLOTS).fill(null);
    this.armor = Object.fromEntries(ARMOR_SLOTS.map(k => [k, null]));
    this.selected = 0;
    /** The caught Buddies (buddies/runtime.js keeps it): saved with the pack, so they travel with it between Ages. */
    this.buddies = null;
    /**
     * The one place every change of what a pack holds is told to (null: nobody listens). `tap(id, delta, place)`: item id, items gained (above 0) or lost (below 0), and `place` = what `withPlace` (actor/carry.js) set for this act, else undefined. Frontier's pack desk
     * (frontier/world/packdesk.js) sets it on a villager's pack to tell the sim "pack of p". Not saved.
     */
    this.tap = null;
    /** Where the act under way takes from or puts into (see `tap`); set only by `withPlace`. */
    this.place = undefined;
  }

  /** Query. The stack in the selected hotbar slot, or null. */
  get held() { return this.slots[this.selected]; }

  /**
   * Command. Adds items, filling matching stacks first, then empty slots (hotbar first). Returns how many did not fit.
   * @param {number} id - item id
   * @param {number} n
   * @param {number} [dur] - durability of a single tool
   * @returns {number} leftover
   */
  add(id, n, dur) {
    const left = this.addQuietly(id, n, dur);
    if (this.tap && n > left) this.tap(id, n - left, this.place);
    return left;
  }

  /** Command. `add` without telling the tap (add's body; the pack desk's own puts of what the sim sent are not changes to report). Returns how many did not fit. */
  addQuietly(id, n, dur) {
    const max = maxStack(id);
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === id && max > 1 && s.n < max) { const put = Math.min(max - s.n, n); s.n += put; n -= put; }
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (!this.slots[i]) {
        const put = Math.min(max, n);
        this.slots[i] = {...newStack(id, put), ...(dur !== undefined ? {dur} : {})};
        n -= put;
      }
    }
    return n;
  }

  /** Query. How many of an item (id) or tag ("#plank") the pack holds. */
  count(spec) {
    let total = 0;
    for (const s of this.slots) if (s && this.matches(s.id, spec)) total += s.n;
    return total;
  }

  /** Pure function. Whether an item id matches a key or "#tag" spec. */
  matches(id, spec) { return spec.startsWith("#") ? matchesTag(items[id].key, spec.slice(1)) : items[id].key === spec; }

  /**
   * Command. Removes up to n items matching a spec, taking from the last slots first (so the hotbar keeps its items). Returns how many were removed.
   * @param {string} spec - item key or "#tag"
   * @param {number} n
   */
  remove(spec, n) {
    let left = n;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s && this.matches(s.id, spec)) { const take = Math.min(s.n, left); s.n -= take; left -= take; if (s.n === 0) this.slots[i] = null; if (this.tap && take > 0) this.tap(s.id, -take, this.place); }
    }
    return n - left;
  }

  /** Command. Removes one from a slot (placing a block, firing a shot). */
  takeOne(slot) {
    const s = this.slots[slot];
    if (!s) return;
    const id = s.id;
    s.n--; if (s.n <= 0) this.slots[slot] = null;
    if (this.tap) this.tap(id, -1, this.place);
  }

  /**
   * Command. Wears a tool in a slot; returns true when it broke. A tool worn out is used up: the tap hears it at the place the inventory is in, else "used" (the pack desk needs a place for every loss: a wooden hoe wearing out in a farmer's hand crashed it).
   * @param {number} slot
   * @param {number} [amount]
   */
  wear(slot, amount = 1) {
    const s = this.slots[slot];
    if (!s || s.dur === undefined) return false;
    s.dur -= amount;
    if (s.dur <= 0) { this.slots[slot] = null; if (this.tap) this.tap(s.id, -1, this.place ?? "used"); return true; }
    return false;
  }

  /** Query. What the worn pieces do together: armour points and the strongest of each effect (armor/catalog.js `wornEffects`). */
  get worn() { return wornEffects(ARMOR_SLOTS.map(k => this.armor[k] ? items[this.armor[k].id] : null)); }

  /** Query. Total armour points. */
  get defense() { return this.worn.points; }

  /** Query. Dynamic light level of the worn pieces (lamp cap, glow visor, crystal), 0 for none. */
  get wornLight() { return this.worn.glow; }

  /**
   * Command. Organises the pack (packsort.js): "merge" tops up partial stacks across the hotbar and the pack and moves nothing else; "sort" merges, then lists the
   * pack by name from its first slot; "group" merges, then lists the pack by type, one type to a row where it fits. The hotbar stays as the player set it
   * (only "merge" touches it), and the selected slot does not change.
   * @param {"merge"|"sort"|"group"} mode
   */
  arrange(mode) {
    const from = mode === "merge" ? 0 : HOTBAR_SLOTS;
    arrangeSlots(this.slots.slice(from), mode, items, PACK_COLUMNS).forEach((s, i) => { this.slots[from + i] = s; });
  }

  /** Query. Whether the pack can take n more of an item. */
  canFit(id, n) {
    let room = 0; const max = maxStack(id);
    for (const s of this.slots) { if (!s) room += max; else if (s.id === id && max > 1) room += max - s.n; }
    return room >= n;
  }

  /**
   * Query. Whether the product of a recipe fits in the pack once the ingredients have left it (a stack the ingredients empty may take the product). Touches no slot.
   * @param {{in: Array<[string, number]>, out: string, n: number}} recipe
   * @example // a pack of 1 slot holding 1 oak_log: craftFits({in: [["oak_log", 1]], out: "oak_planks", n: 4}) is true; the same pack with the log in a stack of 2 and no other free slot is false
   */
  craftFits(recipe) {
    const probe = new Inventory();
    probe.slots = this.slots.map(s => s && {...s});
    for (const [spec, n] of recipe.in) probe.remove(spec, n);
    return probe.canFit(ITEM[recipe.out], recipe.n);
  }

  /**
   * Query. Whether a recipe can be made now.
   * @param {object} recipe
   * @param {Set<string>} stations - stations in reach ("bench", "kiln", "forge")
   */
  canCraft(recipe, stations) {
    if (recipe.station !== "hand" && !stations.has(recipe.station)) return false;
    return recipe.in.every(([spec, n]) => this.count(spec) >= n);
  }

  /**
   * Command. Crafts once: removes ingredients, adds the result. Returns the leftover count that did not fit (to be dropped).
   * @returns {number} leftover
   */
  craft(recipe) {
    for (const [spec, n] of recipe.in) this.remove(spec, n);
    return this.add(ITEM[recipe.out], recipe.n);
  }

  /** Query. A plain object for saving. */
  toJSON() {
    const pack = s => s ? [s.id, s.n, s.dur ?? -1] : 0;
    return {slots: this.slots.map(pack), armor: ARMOR_SAVE_ORDER.map(k => pack(this.armor[k])), selected: this.selected, buddies: this.buddies};
  }

  /** Command. Restores from toJSON output; throws on a bad item id so corrupt saves fail loudly. */
  fromJSON(j) {
    const unpack = a => {
      if (!a) return null;
      const [id, n, dur] = a;
      if (!items[id]) throw new Error(`save holds unknown item id ${id}`);
      if (items[id].replacedBy) return {id: ITEM[items[id].replacedBy], n}; // an item that became another (the Gate Emitter is a Portal Gun now)
      return dur >= 0 ? {id, n, dur} : {id, n};
    };
    this.slots = Array.from({length: TOTAL_SLOTS}, (_, i) => unpack(j.slots[i]));
    ARMOR_SAVE_ORDER.forEach((k, i) => { this.armor[k] = unpack(j.armor[i]); }); // an older save has no legs entry: the slot starts empty
    this.selected = j.selected ?? 0;
    this.buddies = j.buddies ?? null; // an older save has no Buddies
  }
}

/** Query. Recipes that produce a given item key, for the "how do I make this" view. */
export const recipesFor = key => recipes.filter(r => r.out === key);

/**
 * Command (wraps, does not copy). An Inventory that works on the given slot array itself, so a container's 27 slots (game.containers) take, give and stack
 * with the very same code as the player's pack. Changes made through the result change `slots`.
 *
 * @param {Array<{id:number,n:number,dur?:number}|null>} slots
 * @returns {Inventory}
 *
 * @example const chest = inventoryOver(Array(27).fill(null)); chest.add(ITEM.stone, 70); // 0 left over; chest.slots[0].n === 64
 */
export function inventoryOver(slots) {
  const inv = new Inventory();
  inv.slots = slots;
  return inv;
}
