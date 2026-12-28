/**
 * The rules of casting, pure (no game state): mastery, cost, reach, regeneration, whether a cast works, and how the slots of a focus are filled.
 * magic/runtime.js applies them to the game.
 */
import {MAX_MANA, REGEN_PER_SECOND, REGEN_DELAY, MASTERY_CASTS, MASTERY_REACH, MASTERY_COST, OVERCAST_TIER} from "./tuning.js";

/**
 * Pure function. The mastery (0 to 3) of a spell cast `casts` times.
 *
 * @param {number} casts
 * @returns {number}
 *
 * @example masteryOf(0) // 0
 * @example masteryOf(10) // 1
 * @example masteryOf(119) // 2
 * @example masteryOf(120) // 3
 */
export const masteryOf = casts => MASTERY_CASTS.filter(n => casts >= n).length;

/**
 * Pure function. The Mana a spell costs at a mastery, rounded up to a whole point (a cast always costs something).
 *
 * @param {{cost: number}} spell
 * @param {number} mastery
 * @returns {number}
 *
 * @example costAt({cost: 8}, 0) // 8
 * @example costAt({cost: 8}, 2) // 7  (8 * 0.85 = 6.8)
 * @example costAt({cost: 5}, 3) // 4  (5 * 0.7 = 3.5)
 */
export const costAt = (spell, mastery) => Math.ceil(spell.cost * MASTERY_COST[mastery]);

/**
 * Pure function. The reach (blocks) of a spell at a mastery; 0 stays 0 (a spell on yourself).
 *
 * @example reachAt({reach: 16}, 1) // 20
 * @example reachAt({reach: 0}, 3) // 0
 */
export const reachAt = (spell, mastery) => spell.reach * MASTERY_REACH[mastery];

/**
 * Pure function. Mana and the rest clock after `dt` seconds: nothing comes back until REGEN_DELAY seconds have passed since the last cast, then REGEN_PER_SECOND
 * (times 1 + bonus) a second up to the maximum. `since` is the seconds since the last cast.
 *
 * @param {{mana: number, since: number}} s
 * @param {number} dt
 * @param {number} [max]
 * @param {number} [bonus] - share of extra regeneration (a worn charm)
 * @returns {{mana: number, since: number}}
 *
 * @example regenStep({mana: 50, since: 0}, 1) // {mana: 50, since: 1}  (still resting)
 * @example regenStep({mana: 50, since: 1.5}, 1) // {mana: 54, since: 2.5}
 * @example regenStep({mana: 99, since: 5}, 1) // {mana: 100, since: 6}  (stops at the maximum)
 * @example regenStep({mana: 50, since: 1}, 1) // {mana: 52, since: 2}  (only the second half of the step counts)
 */
export function regenStep({mana, since}, dt, max = MAX_MANA, bonus = 0) {
  const restLeft = Math.max(0, REGEN_DELAY - since), active = Math.max(0, dt - restLeft);
  return {mana: Math.min(max, mana + active * REGEN_PER_SECOND * (1 + bonus)), since: since + dt};
}

/**
 * Pure function. What happens when a cast of `cost` Mana is tried with `mana` in the bar: it works, it fizzles (nothing is lost), or (when `push` is on and the
 * spell is small) it is overcast: it works, Mana goes to 0 and the caster is dizzy (slowed for a few seconds, never hurt).
 *
 * @param {number} mana
 * @param {{tier: number}} spell
 * @param {number} cost
 * @param {boolean} push - the caster asked to push it (sneaking while casting)
 * @returns {{result: "ok"|"fizzle"|"overcast", mana: number}}
 *
 * @example tryCast(20, {tier: 1}, 8, false) // {result: "ok", mana: 12}
 * @example tryCast(3, {tier: 1}, 8, false) // {result: "fizzle", mana: 3}
 * @example tryCast(3, {tier: 1}, 8, true) // {result: "overcast", mana: 0}
 * @example tryCast(3, {tier: 4}, 8, true) // {result: "fizzle", mana: 3}  (big spells cannot be pushed)
 */
export function tryCast(mana, spell, cost, push) {
  if (mana >= cost) return {result: "ok", mana: mana - cost};
  if (push && spell.tier <= OVERCAST_TIER) return {result: "overcast", mana: 0};
  return {result: "fizzle", mana};
}

/**
 * Pure function. The spells in the slots of a focus after something changed: each slot keeps its spell while that spell is still known; an empty slot takes the
 * first known spell that no slot holds yet. `fixed` (a focus whose slot 0 is a given spell, like the Glimmer Wand's bridge) pins slot 0 when it is known.
 *
 * @param {(string|null)[]|undefined} slots - the saved slots (any length), or undefined for a focus never filled
 * @param {number} count - slots the focus has
 * @param {string[]} known - ids of the known spells, in table order
 * @returns {(string|null)[]} always `count` long
 *
 * @example fillSlots(undefined, 2, ["light", "bridge", "grow"]) // ["light", "bridge"]
 * @example fillSlots(["grow", null], 2, ["light", "grow"]) // ["grow", "light"]
 * @example fillSlots(["fire"], 2, ["light"]) // ["light", null]  (a spell no longer known leaves its slot)
 * @example fillSlots([], 2, []) // [null, null]
 */
export function fillSlots(slots, count, known) {
  const out = Array.from({length: count}, (_, i) => known.includes(slots?.[i]) ? slots[i] : null);
  for (let i = 0; i < count; i++) out[i] ??= known.find(k => !out.includes(k)) ?? null;
  return out;
}

/**
 * Pure function. The ring of the Cast Wheel: the filled slots of a focus as {slot, id, name, icon} (slot is the index in the focus).
 *
 * @param {(string|null)[]} slots
 * @param {(id: string) => {name: string, icon: string}} describe
 * @returns {{slot: number, id: string, name: string, icon: string}[]}
 *
 * @example wheelOf(["light", null, "grow"], id => ({name: id.toUpperCase(), icon: "i"})) // [{slot: 0, id: "light", name: "LIGHT", icon: "i"}, {slot: 2, id: "grow", name: "GROW", icon: "i"}]
 */
export const wheelOf = (slots, describe) => slots.flatMap((id, slot) => id ? [{slot, id, ...describe(id)}] : []);
