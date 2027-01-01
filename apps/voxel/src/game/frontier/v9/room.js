// Frontier v9 household room (switch room; room1, theory seat's T37-9 / T37-2 FAR MATCH and ROOM1 bar; NOT approved by the owner; far only; default 0).
// PROBLEM: the owner's rule is EVERYTHING HAS A PLACE. In the far a maker piles up goods without limit (bread heaps of about 50,000 loaves a seed-decade, grain listed that sits in no chest); near the player these become
// "N bread do not fit the larder and stay in the sim's store" (match/nearwork.js 153-155): goods with no cell. Making only what sells (makeToDemand, makeToDemandDrew) starved people, because it removed the unsold stock that fed the hungry through gifts.
// RULE: a household has ROOM, the places the near's own containers give it. A maker makes, and a buyer takes delivery, only while the household's stock of that good is below its room. What does not fit is NOT made (the inputs stay, no time is spent) and
// is counted as a no_room event. Stock inside the room stays listed and giveable exactly as before (the gift rule help.js keeps working): room limits making and buying, never giving.
// ROOM, from the near (every number is the near's own; none is invented):
//   slots: one house crate (packdesk.js, one crate per house) of CRATE_SLOTS, plus each ADULT's pack of PACK_SLOTS less COIN_SLOTS (a pack full of goods cannot take payment; stallsale.js COIN_SLOTS);
//   a good fills ceil(units / stack) slots, stack = the stack of the game item the good names (goods_table.js `item`, read from items.js at run time: 64 for grain, bread, planks, logs, stone; 1 for a tool).
//   CONSTRAINT: sum over goods of ceil(units_g / stack_g) <= slots, so the slots a good has left are those the household's other goods do not fill.
// NOT IN THE ROOM (left out on purpose, listed as follow-ups): children's packs (the near's child pack size is not read), the stall crate and work-lot crate (the far does not know which households have one), the field crate (shared by none),
//   and more room by making and placing a crate (recipe 6 planks, items.js R("crate"); needs a crate-making act, a lot spot and a plank buy in the far: not small, not built).
import {ID, GOODS, GOOD, Q} from "./data.js";
import {items, ITEM} from "../../items.js";

/** Slots of a chest or crate block: blockwork.js:29 CONTAINER_SLOTS (27). The test checks this equals the near's export. */
export const CRATE_SLOTS = 27;
/** Slots of a person's pack and hotbar: inventory.js:9-11 TOTAL_SLOTS (HOTBAR_SLOTS 9 + PACK_SLOTS 27 = 36). The test checks it. */
export const PACK_TOTAL_SLOTS = 36;
/** Slots a pack keeps free for coin, one per kind of coin: stallsale.js:54 COIN_SLOTS (3). The test checks it. */
export const COIN_SLOTS = 3;
/** One house crate per house (packdesk.js, houseCrates: one crate per house). */
export const HOUSE_CRATES = 1;

/** Per-run counts of the refusals (measurement; cumulative; reset by roomReset): {made: {good: events}, took: {good: events}}. An event is one maker-day or one delivery turned away. */
export const roomStats = {made: {}, took: {}, gift: {}, estate: {}, garden: {}, bake: {}, shrink: {}, breaks: {}, placed: {}};
const PLACED_ZERO = () => ({days: 0, moverSum: 0, moverMax: 0, estateSum: 0, estateMax: 0}); // room4 (roomplace.js noteDay): units in placed surplus, per day summed and the day's peak

/** Command. Clears roomStats (a new world starts at zero). Mutates roomStats. */
export function roomReset() { for (const k of Object.keys(roomStats)) roomStats[k] = {}; roomStats.placed = PLACED_ZERO(); }
roomReset();

/**
 * Command (room2). Books one no_room event on `channel` (a key of roomStats: gift, estate, garden, bake, shrink) for good g. Mutates roomStats.
 * @example roomNote("gift", G.bread) // roomStats.gift.bread += 1
 */
export function roomNote(channel, g) { roomStats[channel][GOODS[g]] = (roomStats[channel][GOODS[g]] ?? 0) + 1; }

/**
 * Pure function (room2). Centi-units to take out of each good so a household's goods fill no more than `slots`: whole slots are cut from the good that fills the most slots, until it fits. Returns a list as long as `held`.
 * @param {number[]} held centi-units by good @param {number[]} stacks units a slot holds, by good @param {number} slots room
 * @example roomSurplus([12800, 6400], [64, 64], 2) // [6400, 0] (3 slots in 2 slots of room: one slot of the 2-slot good goes)
 * @example roomSurplus([6400], [64], 5) // [0]
 */
export function roomSurplus(held, stacks, slots) {
  const left = held.slice(), out = held.map(() => 0), filled = g => slotsFilled(left[g], stacks[g]);
  let over = held.reduce((s, _, g) => s + filled(g), 0) - slots;
  while (over > 0) {
    let best = 0;
    for (let g = 1; g < left.length; g++) if (filled(g) > filled(best)) best = g;
    const cut = Math.min(over, filled(best)), keep = (filled(best) - cut) * stacks[best] * Q;
    out[best] += left[best] - keep; left[best] = keep; over -= cut;
  }
  return out;
}

/**
 * Query (reads ID.v9.room). Whether the room rule is on.
 * @example roomOn() // false by default
 */
export const roomOn = () => !!ID.v9.room;

/**
 * Pure function. The slots a household owns: its house crate(s) plus each adult's pack less the coin slots.
 * @param {number} adults members of the household who are adult (18+)
 * @example slotsOf(2) // 93 = 27 + 2 x (36 - 3)
 * @example slotsOf(0) // 27 (a house of children keeps its crate)
 */
export function slotsOf(adults) { return HOUSE_CRATES * CRATE_SLOTS + adults * (PACK_TOTAL_SLOTS - COIN_SLOTS); }

/**
 * Pure function. The slots a heap of `centi` centi-units fills when one slot holds `stack` units.
 * @example slotsFilled(6400, 64) // 1 (64 units, one full stack)
 * @example slotsFilled(6500, 64) // 2 (the 65th unit opens a slot)
 * @example slotsFilled(0, 64) // 0
 */
export function slotsFilled(centi, stack) { return Math.ceil(centi / Q / stack - 1e-9); }

/**
 * Pure function. Centi-units of good g a household can still take: the slots its OTHER goods leave free times the stack, less what it holds of g (never below 0).
 * @param {number} slots slots owned @param {number} otherSlots slots the other goods fill @param {number} stack units a slot holds of g @param {number} held centi-units of g held
 * @example freeCenti(93, 3, 64, 0) // 576000 (90 free slots of 64 units)
 * @example freeCenti(93, 3, 64, 576000) // 0 (full)
 * @example freeCenti(93, 100, 64, 0) // 0 (the other goods already overfill the room)
 */
export function freeCenti(slots, otherSlots, stack, held) { return Math.max(0, (slots - otherSlots) * stack * Q - held); }

/** Query. The stack size (units a slot holds) of good index g: the stack of the game item the good names. Throws when the good names no game item. */
export function stackOf(g) {
  const id = GOOD[GOODS[g]].item, item = ITEM[id] === undefined ? undefined : items[ITEM[id]];
  if (!item) throw new Error("room: good " + GOODS[g] + " names item " + id + ", which the game does not have");
  return item.stack;
}

/**
 * Query. Centi-units of each good a household holds: its members' stores plus what its members have listed on the town's stall (claims [owner id, centi-units, ask]).
 * @param {{claims: Array<Array<Array>>}} t the town @param {Array<{id: number, hold: number[]}>} members
 * And the placed surplus of this house (room4, roomplace.js: t.placed entries {owner, ids, q}; ids = the other members of the house the goods sit in): goods a mover or a dead person left in the house; they fill its room.
 * @example heldAll({claims: [[[7, 300, 1]]]}, [{id: 7, hold: [200]}]) // [500] (one good: 200 in the store, 300 on the stall)
 * @example heldAll({claims: [[]], placed: [{owner: 9, ids: [7], q: [50]}]}, [{id: 7, hold: [200]}]) // [250] (50 more sit in the house for 9, who moved out)
 */
export function heldAll(t, members) {
  const ids = new Set(members.map(m => m.id)), here = (t.placed ?? []).filter(e => e.ids.some(i => ids.has(i)));
  return GOODS.map((_, g) => members.reduce((s, m) => s + (m.hold[g] ?? 0), 0) + t.claims[g].reduce((s, c) => (ids.has(c[0]) ? s + c[1] : s), 0) + here.reduce((s, e) => s + e.q[g], 0));
}

/**
 * Query. Centi-units of good g the household of `pool` ({members, adults}) can still make or take in town t.
 * @example roomFree(t, {members: [m], adults: [m]}, G.bread) // 384000 for an empty household of one adult: 27 + 33 = 60 slots of 64 loaves = 3840 loaves
 */
export function roomFree(t, pool, g, drawn = {}) { // drawn (room2): {good index: centi-units} about to leave the household's stores (a home bake's wheat)
  const held = heldAll(t, pool.members).map((q, h) => q - (drawn[h] ?? 0));
  let other = 0;
  for (let h = 0; h < held.length; h++) if (h !== g) other += slotsFilled(held[h], stackOf(h));
  return freeCenti(slotsOf(pool.adults.length), other, stackOf(g), held[g]);
}

/**
 * Pure function. Centi-units of good g that one person's OWN PACK can still take when he belongs to no household (no crate to share): an adult's pack of PACK_TOTAL_SLOTS less COIN_SLOTS, nothing for a child
 * (slotsOf counts packs of adults only). `held` is what he already holds, centi-units by good index.
 * @example packFree(true, [0, 0], 0) // 33 slots x stackOf(0) x Q, the whole pack of an adult with nothing on him
 * @example packFree(false, [0, 0], 0) // 0 (a child has no pack in slotsOf)
 */
export function packFree(adult, held, g) {
  let other = 0;
  for (let h = 0; h < held.length; h++) if (h !== g) other += slotsFilled(held[h], stackOf(h));
  return freeCenti(adult ? PACK_TOTAL_SLOTS - COIN_SLOTS : 0, other, stackOf(g), held[g]);
}

/**
 * Command. The plan (centi-units) of a maker whose household is `pool`, cut to what fits. A cut to 0 is a no_room event for the good. Mutates roomStats. Returns the new plan.
 * @example roomPlan(t, pool, G.bread, 500) // 500 with room; 0 and one made-event for bread when the household is full
 */
export function roomPlan(t, pool, g, plan) {
  const free = roomFree(t, pool, g);
  if (plan > 0 && free <= 0) { roomStats.made[GOODS[g]] = (roomStats.made[GOODS[g]] ?? 0) + 1; return 0; }
  return Math.min(plan, free);
}

/**
 * Command. Centi-units of a delivery of qty the buyer's household can take; 0 (and a took-event for the good) when it is full. Mutates roomStats. Returns the units that fit.
 * @example roomTake(t, pool, G.grain, 900) // 900 with room, 0 when full
 */
export function roomTake(t, pool, g, qty) {
  const free = roomFree(t, pool, g);
  if (qty > 0 && free <= 0) { roomStats.took[GOODS[g]] = (roomStats.took[GOODS[g]] ?? 0) + 1; return 0; }
  return Math.min(qty, free);
}
