/**
 * A miner makes his own pick with the player's verbs (STOPGAP chain, not approved by the owner): a pick wears out and nothing else replaces it, so when the pack holds none he makes the cheapest tier that does the job.
 * RUBBLE pick (tier 1: stone, coal, copper ore): 3 rubble from his pack or crate and 1 log of a woodcutter's crate for the sticks, at the workbench beside his crate; no kiln.
 * COPPER pick (tier 2: also iron, silver, gold ore): 3 lumps from his crate and 4 logs, smelted at the kiln beside his crate (a log gives a coal, a coal and a lump give an ingot), then planks, sticks and the pick at the bench.
 * Every recipe is the game's own (items.js `recipes`); the pack desk (packdesk.js) hears each craft as the pack's change and books it as a near craft (ledger event pack_make).
 *
 * Glossary: chain = the crafts from the head material and logs to a pick; tier = the pick's material (items.js TIERS).
 */
import {ActorRefusal} from "../../actor/actor.js";
import {inventoryOver} from "../../inventory.js";
import {recipes} from "../../items.js";

/** What a pick is made of: from the recipes (items.js) `<tier>_pickaxe` = 3 head + 2 stick, an ingot = 1 lump + 1 coal at a kiln, a coal = 1 log at a kiln, 4 planks = 1 log, 4 sticks = 2 planks. */
export const INGOT_KEY = "copper_ingot", LUMP_KEY = "copper_lump", COAL_KEY = "coal", STICK_KEY = "stick", RUBBLE_KEY = "rubble";
/** Pure function. The item key of a tier's pick. @example pickKeyOf("rubble") // "rubble_pickaxe" */
export const pickKeyOf = tier => `${tier}_pickaxe`;

/**
 * Pure function. What the chain of one pick takes from crates and the pack, by tier.
 *
 * @param {Array<{out: string, in: Array<[string, number]>, n?: number, station?: string}>} all - items.js `recipes`
 * @param {string} tier - "rubble" or "copper"
 * @returns {{pick: string, head: string, headN: number, lumps: number, logs: number, ingots: number}} head = the material of the pick's head (rubble, or copper_ingot); lumps = copper lumps to take (0 for rubble); logs = logs to take (coal + planks of the sticks)
 *
 * @example pickNeeds(recipes, "copper") // {pick: "copper_pickaxe", head: "copper_ingot", headN: 3, lumps: 3, logs: 4, ingots: 3}
 * @example pickNeeds(recipes, "rubble") // {pick: "rubble_pickaxe", head: "rubble", headN: 3, lumps: 0, logs: 1, ingots: 0}
 */
export function pickNeeds(all, tier) {
  const pick = all.find(r => r.out === pickKeyOf(tier)), sticks = pick.in.find(([k]) => k === STICK_KEY)[1], [head, headN] = pick.in.find(([k]) => k !== STICK_KEY);
  const stick = all.find(r => r.out === STICK_KEY && r.station === "hand"), planksOf = r => r.in.find(([k]) => k === "#plank")[1], plank = all.find(r => r.out.endsWith("_planks"));
  const planks = Math.ceil(sticks / stick.n) * planksOf(stick), plankLogs = Math.ceil(planks / plank.n), ingots = head === INGOT_KEY ? headN : 0;
  return {pick: pick.out, head, headN, lumps: ingots, logs: ingots + plankLogs, ingots};
}

/**
 * Query. The steps of one pick's chain for a miner standing anywhere: take the head material from his pack and crate and the logs from his own pack and crate (a woodcutter crate is not his: he buys what is missing), smelt at the kiln (copper only), craft at the bench.
 * Refuses in words, before any walk, when the pack and crate lack the head material or the logs are short and nobody sells them.
 *
 * @param {object} o
 * @param {{x: number, y: number, z: number}} o.crate - the miner's chest @param {{x: number, y: number, z: number}} o.kiln @param {{x: number, y: number, z: number}} o.bench
 * @param {Array<{x: number, y: number, z: number}>} o.houseCrate - his own house crate, where what he bought is put (null: none) @param {Function} o.buyLogs - (actor, missing logs) => the steps that buy them (refuses when nobody sells); the default refuses @param {(cell) => Array} o.near - walk steps to within reach of a cell
 * @param {string} [o.tier] - "rubble" (default, the cheapest) or "copper"
 * @returns {Array} errand steps
 *
 * @example pickSteps({crate: c, kiln: k, bench: b, near: () => []}).map(s => s.label) // ["take what the pick is made of", "make the pick"]
 * @example pickSteps({crate: c, kiln: k, bench: b, near: () => [], tier: "copper"}).map(s => s.label) // ["take what the pick is made of", "smelt the ingots", "make the pick"]
 */
export function pickSteps({crate, kiln, bench, houseCrate = null, buyLogs = (a, n) => { throw new ActorRefusal(`cannot make a pick: it takes ${n} more logs than his pack and crate hold, and nobody sells them to him`); }, near, tier = "rubble"}) {
  const need = pickNeeds(recipes, tier), craft = (label, key) => ({label, job: a => a.craftJob(key)});
  const takeKey = need.lumps ? LUMP_KEY : need.head, takeN = need.lumps || need.headN; // copper: the lumps (smelted below); rubble: the head itself
  const woodKey = a => recipes.find(r => r.out.endsWith("_planks") && a.count(r.in[0][0]) > 0)?.out ?? (() => { throw new ActorRefusal("has no log to make planks of"); })();
  const take = {label: "take what the pick is made of", steps: a => {
    const have = a.count(takeKey), fromCrate = Math.max(0, takeN - have), inCrate = a.countAt(crate, takeKey); // countAt: what he may take (a crate shared by several households holds goods that are not his)
    if (inCrate < fromCrate) throw new ActorRefusal(`cannot make a pick: it takes ${takeN} ${takeKey}, the pack holds ${have} and the crate ${inCrate}`);
    const logsHave = a.count("#log"), logsFromCrate = Math.min(a.countAt(crate, "#log"), Math.max(0, need.logs - logsHave));
    const logsFromHouse = houseCrate ? Math.min(a.countAt(houseCrate, "#log"), Math.max(0, need.logs - logsHave - logsFromCrate)) : 0, logsShort = need.logs - logsHave - logsFromCrate - logsFromHouse;
    const crateSteps = [{label: `take ${fromCrate} ${takeKey}`, n: fromCrate, job: a2 => a2.takeJob(crate, takeKey, fromCrate)}, {label: `take ${logsFromCrate} logs`, n: logsFromCrate, job: a2 => a2.takeJob(crate, "#log", logsFromCrate)}].filter(s => s.n > 0);
    const houseSteps = logsFromHouse ? [...near(houseCrate), {label: `take ${logsFromHouse} logs from the house crate`, job: a2 => a2.takeJob(houseCrate, "#log", logsFromHouse)}] : [];
    return [...(crateSteps.length ? [...near(crate), ...crateSteps] : []), ...houseSteps, ...(logsShort > 0 ? buyLogs(a, logsShort) : [])]; // the logs come from his own pack, work crate or house crate, else he buys them: a woodcutter's crate is the woodcutter's, taking from it is theft
  }};
  const smelt = {label: "smelt the ingots", steps: () => [...near(kiln), ...Array.from({length: need.ingots}, (_, i) => craft(`make coal ${i + 1} of ${need.ingots}`, COAL_KEY)), ...Array.from({length: need.ingots}, (_, i) => craft(`smelt ingot ${i + 1} of ${need.ingots}`, INGOT_KEY))]};
  const make = {label: "make the pick", steps: () => [...near(bench), {label: "make planks by hand", job: a => a.craftJob(woodKey(a))}, craft("make sticks by hand", STICK_KEY), craft("make the pick", need.pick)]};
  return need.ingots ? [take, smelt, make] : [take, make];
}
