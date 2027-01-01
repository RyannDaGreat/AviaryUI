/**
 * Which pick a miner holds for a block, and whether he makes a copper pick (main's ruling, not approved by the owner): every trade uses the cheapest tier that does its job. A rubble pick (tier 1) breaks stone, coal and copper
 * ore; iron, silver and gold ore (tier 2) need a copper pick. The miner leaves tier-2 ore in place, remembers where he saw it, and makes a copper pick only when what the pick's whole life of such ore would fetch is more than
 * what the pick costs (its lumps and his making time). No fixed switch: the rule compares two worths.
 * Worth is in copper coins: a lump's worth is what it is struck into (coins.js STRIKES; the strike counts are invented). Iron has no strike: it is worth a copper lump (invented, not approved by the owner).
 *
 * Glossary: tier = the strength of a pick (items.js TIERS tier) or the strength a block asks (blocks.js tier); seen = exposed, lit and in view (minevein.js).
 */
import {COPPER_PER_SILVER, SILVER_PER_GOLD, STRIKES} from "../coins.js";
import {TIERS, items, ITEM, recipes} from "../../items.js";
import {blocks, ID} from "../../blocks.js";
import {breakTime} from "../../blockwork.js";
import {CRAFT_SECONDS} from "../../actor/actor.js";
import {pickKeyOf, LUMP_KEY, INGOT_KEY, pickNeeds} from "./pickchain.js";

/** The pick tiers a miner makes, cheapest first: the items.js TIERS from the first (wood) up to copper, no table of its own. The wooden pick lifts stone (tier 0) and makes the rubble for the first rubble pick; the player crafts it with the same recipe. */
export const PICK_TIERS = TIERS.slice(0, TIERS.findIndex(t => t.key === "copper") + 1).map(t => t.key);
/** The coin of each strike in copper coins, by the item it is struck from. */
const COIN_COPPER = {copper_coin: 1, silver_coin: COPPER_PER_SILVER, gold_coin: COPPER_PER_SILVER * SILVER_PER_GOLD};

/**
 * Pure function. The strength a block asks of a pick (blocks.js tier; 0 for a block any pick lifts).
 * @param {number} id - block id @returns {number}
 * @example blockTier(ID.copper_ore) // 1
 * @example blockTier(ID.iron_ore) // 2
 * @example blockTier(ID.stone) // 0
 */
export const blockTier = id => blocks[id].tier ?? 0;

/**
 * Pure function. The pick key of the cheapest tier in a pack that lifts a block of tier `need`.
 * @param {number} need - blockTier @param {string[]} held - pick keys in the pack @returns {string|null}
 * @example pickFor(1, ["copper_pickaxe", "rubble_pickaxe"]) // "rubble_pickaxe"
 * @example pickFor(2, ["rubble_pickaxe"]) // null
 * @example pickFor(0, []) // null
 */
export function pickFor(need, held) {
  const tierOf = key => TIERS.find(t => pickKeyOf(t.key) === key).tier;
  return [...held].sort((p, q) => tierOf(p) - tierOf(q)).find(key => tierOf(key) >= need) ?? null;
}

/**
 * Pure function. What one lump (or nugget) of a metal fetches, in copper coins: what it is struck into (STRIKES: a copper lump becomes an ingot and the ingot coins).
 * @param {string} key - "copper_lump", "iron_lump", "silver_lump" or "gold_nugget" @returns {number}
 * @example lumpWorth("copper_lump") // 10
 * @example lumpWorth("silver_lump") // 400
 * @example lumpWorth("iron_lump") // 10
 */
export function lumpWorth(key) {
  if (key === "iron_lump") return lumpWorth(LUMP_KEY);
  const base = key === LUMP_KEY ? INGOT_KEY : key, [coin, n] = STRIKES.find(([, , ins]) => ins[0][0] === base);
  return n * COIN_COPPER[coin];
}

/**
 * Pure function. Whether a copper pick pays: the worth of the tier-2 ore he has seen (at most one ore per stroke of the pick's life) against the worth of the lumps it takes and of the time of making it, which he
 * would have spent breaking copper ore with the rubble pick.
 * @param {string[]} seen - the drop key of each tier-2 ore cell seen and still standing (iron_lump, silver_lump, gold_nugget) @param {number} strokes - the copper pick's life in strokes (items.js TIERS dur)
 * @param {number} lumps - lumps the pick takes @param {number} makingSeconds @param {number} secondsPerLump - seconds of breaking one copper ore with the rubble pick
 * @returns {{pays: boolean, worth: number, cost: number}}
 * @example copperPickPays(["silver_lump"], 200, 3, 36, 1.1) // {pays: true, worth: 400, cost: 357}
 * @example copperPickPays(["iron_lump"], 200, 3, 36, 1.1) // {pays: false, worth: 10, cost: 357}
 */
export function copperPickPays(seen, strokes, lumps, makingSeconds, secondsPerLump) {
  const worth = [...seen].map(lumpWorth).sort((a, b) => b - a).slice(0, strokes).reduce((s, w) => s + w, 0);
  const cost = Math.round(lumps * lumpWorth(LUMP_KEY) + makingSeconds / secondsPerLump * lumpWorth(LUMP_KEY));
  return {pays: worth > cost, worth, cost};
}

/**
 * Query (reads the item and block registries). The numbers of the copper pick's price for `copperPickPays`: the pick's life, its lumps, the seconds of its making (one craft each for the coals, the ingots, planks, sticks and the
 * pick; the walk is not counted) and the seconds of breaking one copper ore with the rubble pick.
 * @returns {{strokes: number, lumps: number, makingSeconds: number, secondsPerLump: number}}
 * @example copperPickPrice() // {strokes: 200, lumps: 3, makingSeconds: 36, secondsPerLump: 1.114...}
 */
export function copperPickPrice() {
  const need = pickNeeds(recipes, "copper"), crafts = need.ingots * 2 + 3;
  return {strokes: TIERS.find(t => t.key === "copper").dur, lumps: need.lumps, makingSeconds: crafts * CRAFT_SECONDS,
    secondsPerLump: breakTime(blocks[ID.copper_ore], items[ITEM.rubble_pickaxe]).time};
}
