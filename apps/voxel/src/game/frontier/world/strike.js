/**
 * A miner strikes coin with the player's verbs (STOPGAP, not approved by the owner): at the start of his day he takes the metal in his crate and the coal he dug, smelts copper lumps to ingots at the kiln beside his crate
 * and strikes coin at the forge beside it, by the recipes of coins.js STRIKES (the game's own craft verb at a forge block). Silver and gold have no ingot: a silver lump or a gold nugget and a coal are struck as they are.
 * The ledger side (the coin entering the person's purse from the source "mint") is the pack desk's: it hears the craft of a coin item (packdesk.js, kernel9's near_mint).
 *
 * Glossary: strike = one craft at the forge that makes coins; batch = every strike one visit to the crate takes metal for; reserve = lumps kept back in the crate for a copper pick.
 */
import {ActorRefusal} from "../../actor/actor.js";
import {inventoryOver} from "../../inventory.js";
import {STRIKES} from "../coins.js";
import {COAL_KEY, INGOT_KEY, LUMP_KEY} from "./pickchain.js";

/** The metal each strike is struck from and the coin it makes, from coins.js STRIKES (copper: the ingot, made from a lump at the kiln first). [{coin, metal, lump, perStrike}] */
export const STRIKE_OF = STRIKES.map(([coin, n, inputs]) => ({coin, perStrike: n, metal: inputs[0][0], lump: inputs[0][0] === INGOT_KEY ? LUMP_KEY : inputs[0][0]}));

/**
 * Pure function. What a batch of strikes takes from a crate: for each metal the units to strike, the dearest metal first, each unit costing one coal (the copper unit's coal is the kiln's), at most the coal there is.
 * @param {Record<string, number>} stock - the crate's count of each lump key (copper_lump, silver_lump, gold_nugget), plus coal @param {number} reserve - copper lumps kept back
 * @returns {Array<{coin: string, lump: string, n: number}>} batches (n > 0), gold, silver, copper
 * @example strikePlan({copper_lump: 5, silver_lump: 2, gold_nugget: 0, coal: 4}, 3) // [{coin: "silver_coin", lump: "silver_lump", n: 2}, {coin: "copper_coin", lump: "copper_lump", n: 2}]
 * @example strikePlan({copper_lump: 5, silver_lump: 0, gold_nugget: 0, coal: 0}, 0) // []
 */
export function strikePlan(stock, reserve) {
  let coal = stock.coal ?? 0;
  return [...STRIKE_OF].reverse().map(s => {
    const have = Math.max(0, (stock[s.lump] ?? 0) - (s.lump === LUMP_KEY ? reserve : 0)), n = Math.min(have, coal);
    coal -= n;
    return {coin: s.coin, lump: s.lump, n};
  }).filter(b => b.n > 0);
}

/**
 * Query. The steps of one batch of strikes: take the metal and the coal from the crate, smelt the copper at the kiln, strike every coin at the forge. Refuses in words, before any walk, when nothing can be struck.
 * @param {object} o @param {{x: number, y: number, z: number}} o.crate @param {{x: number, y: number, z: number}} o.kiln @param {{x: number, y: number, z: number}} o.forge @param {(cell) => Array} o.near
 * @param {number} o.reserve - copper lumps kept back @returns {Array} errand steps
 * @example strikeSteps({crate: c, kiln: k, forge: f, near: () => [], reserve: 0}).map(s => s.label) // ["take the metal and the coal", "smelt the copper", "strike the coin"]
 */
export function strikeSteps({crate, kiln, forge, near, reserve}) {
  const craft = (label, key) => ({label, job: a => a.craftJob(key)});
  const stockOf = a => { const inv = inventoryOver(a.slotsAt(crate)); return Object.fromEntries([...STRIKE_OF.map(s => s.lump), COAL_KEY].map(k => [k, inv.count(k)])); };
  let plan = [];
  const take = {label: "take the metal and the coal", steps: a => {
    plan = strikePlan(stockOf(a), reserve);
    if (!plan.length) throw new ActorRefusal("nothing to strike: the crate holds no metal with coal for it");
    const coal = plan.reduce((s, b) => s + b.n, 0);
    return [...near(crate), ...plan.map(b => ({label: `take ${b.n} ${b.lump}`, job: a2 => a2.takeJob(crate, b.lump, b.n)})), {label: `take ${coal} ${COAL_KEY}`, job: a2 => a2.takeJob(crate, COAL_KEY, coal)}];
  }};
  const smelt = {label: "smelt the copper", steps: () => {
    const copper = plan.find(b => b.lump === LUMP_KEY)?.n ?? 0;
    return copper ? [...near(kiln), ...Array.from({length: copper}, (_, i) => craft(`smelt ingot ${i + 1} of ${copper}`, INGOT_KEY))] : [];
  }};
  const strike = {label: "strike the coin", steps: () => [...near(forge), ...plan.flatMap(b => Array.from({length: b.n}, (_, i) => craft(`strike ${b.coin} ${i + 1} of ${b.n}`, b.coin)))]};
  return [take, smelt, strike];
}
