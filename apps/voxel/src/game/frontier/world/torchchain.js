/**
 * A miner makes his own torches with the player's verbs (STOPGAP, not approved by the owner): the 16 he has from the founding of the town are hung one by one where the gallery is too dark to work, and when the pack holds none he makes more:
 * the player's recipe (items.js: 1 stick and 1 coal make 4 torches). Order for what he lacks (main's ruling, not approved by the owner): his own pack, crate and house crate; then buy it (coal when the books know coal, else logs);
 * then do it himself the player's way: the player's own charcoal is the kiln recipe `coal` = 1 log (items.js), so a miner with logs and no coal burns his coal at the kiln beside his crate, and the sticks come from planks he makes by hand from a log.
 * One batch is what one log makes as sticks (8 crafts of 4 torches). Without a torch he cannot work where it is dark (pitdig.js lightSteps refuses).
 *
 * Glossary: batch = the torches one visit makes: as many crafts as the sticks one log gives, or as the coal he holds and the logs he can burn allow.
 */
import {ActorRefusal} from "../../actor/actor.js";
import {inventoryOver} from "../../inventory.js";
import {recipes} from "../../items.js";
import {COAL_KEY, STICK_KEY} from "./pickchain.js";

export const TORCH_KEY = "torch";

/**
 * Pure function. What a batch of torches takes: the crafts of the torch recipe the sticks of one log allow, the sticks and the coal they take, and the planks and the log those sticks come from.
 * @param {Array<{out: string, in: Array<[string, number]>, n?: number, station?: string}>} all - items.js `recipes`
 * @returns {{crafts: number, sticks: number, coal: number, planks: number, logs: number, perCraft: number, perStickCraft: number, perStick: number}}
 * @example torchNeeds(recipes) // {crafts: 8, sticks: 8, coal: 8, planks: 4, logs: 1, perCraft: 4}, perStickCraft: 4, perStick: 1 (one log: 4 planks, 8 sticks, 8 crafts of 4 torches)
 */
export function torchNeeds(all) {
  const torch = all.find(r => r.out === TORCH_KEY), stick = all.find(r => r.out === STICK_KEY && r.station === "hand"), plank = all.find(r => r.out.endsWith("_planks"));
  const perStick = torch.in.find(([k]) => k === STICK_KEY)[1], planksPerStickCraft = stick.in.find(([k]) => k === "#plank")[1];
  const planks = plank.n, sticks = Math.floor(planks / planksPerStickCraft) * stick.n, crafts = Math.floor(sticks / perStick);
  return {crafts, sticks: crafts * perStick, coal: crafts * torch.in.find(([k]) => k === COAL_KEY)[1], planks, logs: 1, perCraft: torch.n, perStickCraft: stick.n, perStick};
}

/**
 * Pure function. What one visit does with what a miner holds: how many crafts, how much coal to burn at the kiln from logs, what to take from the crate and the house crate, and how many logs are still short (to buy). `crafts` 0 means
 * he can make nothing yet: `batchCoal` and `batchLogs` then say what a whole batch would take (coal to buy when the books know coal; else the logs to buy, coal included).
 * @param {ReturnType<typeof torchNeeds>} need
 * @param {{coal: {pack: number, crate: number, house: number}, logs: {pack: number, crate: number, house: number}}} have
 * @returns {{crafts: number, coalMake: number, coalFromCrate: number, coalFromHouse: number, logsFromCrate: number, logsFromHouse: number, logsShort: number, batchCoal: number, batchLogs: number}}
 * @example planTorches(torchNeeds(recipes), {coal: {pack: 0, crate: 0, house: 0}, logs: {pack: 9, crate: 0, house: 0}}) // {crafts: 8, coalMake: 8, ..., logsShort: 0}: one log of sticks and 8 burnt to coal
 * @example planTorches(torchNeeds(recipes), {coal: {pack: 3, crate: 0, house: 0}, logs: {pack: 0, crate: 0, house: 0}}).logsShort // 1 (3 crafts from the coal he has, the sticks' log to buy)
 * @example planTorches(torchNeeds(recipes), {coal: {pack: 0, crate: 0, house: 0}, logs: {pack: 1, crate: 0, house: 0}}).crafts // 0 (a log for the sticks and none to burn)
 */
export function planTorches(need, have) {
  const sum = o => o.pack + o.crate + o.house, coalPer = need.coal / need.crafts, coalHave = sum(have.coal), logsHave = sum(have.logs);
  const crafts = Math.min(need.crafts, Math.floor((coalHave + Math.max(0, logsHave - need.logs)) / coalPer)), coalWanted = crafts * coalPer, coalMake = Math.max(0, coalWanted - coalHave);
  const logsWanted = need.logs + coalMake, fromCrate = (want, o) => Math.min(o.crate, Math.max(0, want - o.pack)), fromHouse = (want, o) => Math.min(o.house, Math.max(0, want - o.pack - fromCrate(want, o)));
  return {crafts, coalMake, coalFromCrate: fromCrate(coalWanted, have.coal), coalFromHouse: fromHouse(coalWanted, have.coal), logsFromCrate: fromCrate(logsWanted, have.logs), logsFromHouse: fromHouse(logsWanted, have.logs),
    logsShort: Math.max(0, logsWanted - logsHave), batchCoal: Math.max(0, need.coal - coalHave), batchLogs: Math.max(0, need.logs + Math.max(0, need.coal - coalHave) - logsHave)};
}

/**
 * Query. The steps of one batch of torches for a miner standing anywhere: take the coal and the logs from his pack and crates, buy what is short, at the kiln by his crate burn coal from logs for the crafts that have no coal, then at the bench by his crate
 * make the planks, the sticks and the torches. Makes fewer crafts when coal and logs are short of a batch; when he can make none, buys coal (if `coalSold`) or the logs of a whole batch, which refuses in words when nobody sells.
 * @param {object} o
 * @param {{x: number, y: number, z: number}} o.crate - the miner's chest @param {Array<{x: number, y: number, z: number}>} o.houseCrate - his own house crate (null: none) @param {boolean} o.coalSold - whether the books know coal, so a stall can sell it
 * @param {Function} o.buyCoal - (actor, missing coal) => the steps that buy it (refuses when nobody sells) @param {Function} o.buyLogs - (actor, missing logs) => the steps that buy them (refuses when nobody sells) @param {Function} o.near - cell => walk steps @param {{x: number, y: number, z: number}} o.bench @param {{x: number, y: number, z: number}} o.kiln
 * @returns {Array} errand steps
 * @example torchSteps({crate: c, bench: b, kiln: k, houseCrate: null, near: () => [], buyLogs: () => [], buyCoal: () => []}).map(s => s.label) // ["take what the torches are made of", "burn coal from logs", "make the torches"]
 */
export function torchSteps({crate, bench, kiln, houseCrate = null, coalSold = false, buyLogs, buyCoal, near}) {
  const need = torchNeeds(recipes), craft = (label, key) => ({label, job: a => a.craftJob(key)});
  const woodKey = a => recipes.find(r => r.out.endsWith("_planks") && a.count(r.in[0][0]) > 0)?.out ?? (() => { throw new ActorRefusal("has no log to make planks of"); })();
  const state = {crafts: 0, coalMake: 0}; // set by the take step once he holds what a batch is made of: a take that only fetched logs by hand leaves it 0, the chain ends and is begun again with the logs in his pack
  const countsIn = (a, key) => ({pack: a.count(key), crate: a.countAt(crate, key), house: houseCrate ? a.countAt(houseCrate, key) : 0}); // countAt: what he may take
  const take = {label: "take what the torches are made of", steps: a => {
    const plan = planTorches(need, {coal: countsIn(a, COAL_KEY), logs: countsIn(a, "#log")});
    if (plan.crafts === 0) return coalSold ? buyCoal(a, plan.batchCoal) : buyLogs(a, plan.batchLogs); // nothing of his own to make a torch of: he is sent to buy (refuses in words after the errand is started)
    state.crafts = plan.crafts; state.coalMake = plan.coalMake;
    const crateSteps = [{label: `take ${plan.coalFromCrate} coal`, n: plan.coalFromCrate, job: a2 => a2.takeJob(crate, COAL_KEY, plan.coalFromCrate)}, {label: `take ${plan.logsFromCrate} logs`, n: plan.logsFromCrate, job: a2 => a2.takeJob(crate, "#log", plan.logsFromCrate)}].filter(s => s.n > 0);
    const houseTakes = [{label: `take ${plan.coalFromHouse} coal from the house crate`, n: plan.coalFromHouse, job: a2 => a2.takeJob(houseCrate, COAL_KEY, plan.coalFromHouse)}, {label: `take ${plan.logsFromHouse} logs from the house crate`, n: plan.logsFromHouse, job: a2 => a2.takeJob(houseCrate, "#log", plan.logsFromHouse)}].filter(s => s.n > 0);
    return [...(crateSteps.length ? [...near(crate), ...crateSteps] : []), ...(houseTakes.length ? [...near(houseCrate), ...houseTakes] : []), ...(plan.logsShort > 0 ? buyLogs(a, plan.logsShort) : [])];
  }};
  const burn = {label: "burn coal from logs", steps: () => state.coalMake > 0 ? [...near(kiln), ...Array.from({length: state.coalMake}, (_, i) => craft(`make coal ${i + 1} of ${state.coalMake}`, COAL_KEY))] : []}; // the player's own charcoal: items.js R("coal", 1, [["#log", 1]], "kiln")
  const make = {label: "make the torches", steps: () => state.crafts === 0 ? [] : [...near(bench), {label: "make planks by hand", job: a => a.craftJob(woodKey(a))}, ...Array.from({length: Math.ceil(state.crafts * need.perStick / need.perStickCraft)}, (_, i) => craft(`make sticks by hand ${i + 1}`, STICK_KEY)), ...Array.from({length: state.crafts}, (_, i) => craft(`make torches ${i + 1} of ${state.crafts}`, TORCH_KEY))]};
  return [take, burn, make];
}
