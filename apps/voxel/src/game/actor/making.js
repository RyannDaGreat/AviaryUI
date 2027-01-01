/**
 * A maker's errand (the fletcher's arrows, the bowyer's bows, any craft of the player's recipes): take what the recipe needs out of a crate, work at the bench with the player's craft verb,
 * put what was made in a crate. The recipe is the game's own (items.js `recipes`); nothing is made from nothing: when the crate lacks an input the errand stops and says which and by how much, and
 * what a missing input could come from (a stick from planks, by hand, is made on the way: the player's recipe). Every figure here is invented, not approved by owner.
 *
 * Glossary: batch = one craft (a recipe gives `n` of its product); stock = what the crate holds; hand recipe = a recipe that needs no station (sticks from planks).
 */
import {ActorRefusal} from "./actor.js";
import {inventoryOver} from "../inventory.js";

/**
 * Pure function. What a run of batches takes from the crate: each input of the recipe times the batches, less what the pack already holds; an input the stock cannot cover that a hand recipe makes
 * (by its item key) is made from that recipe's inputs instead, whole crafts of it.
 *
 * @param {{out: string, in: Array<[string, number]>}} recipe
 * @param {number} batches
 * @param {(spec: string) => number} have - how many the pack holds now
 * @param {(spec: string) => number} stock - how many the crate holds
 * @param {Array<{out: string, n: number, in: Array<[string, number]>, station: string}>} handRecipes - recipes with no station
 * @returns {{fetch: Array<[string, number]>, prepare: Array<[string, number]>, short: Array<[string, number]>}} fetch: [spec, count] to take from the crate; prepare: [item key, crafts] by hand first; short: [spec, count] the crate cannot give
 *
 * @example planFetch({out: "hunting_bow", in: [["stick", 3], ["fiber", 3], ["#plank", 1]]}, 1, () => 0, s => ({stick: 0, fiber: 3, "#plank": 4})[s], [{out: "stick", n: 4, in: [["#plank", 2]], station: "hand"}])
 * // {fetch: [["fiber", 3], ["#plank", 3]], prepare: [["stick", 1]], short: []}
 * @example planFetch({out: "rnd_arrow", in: [["iron_ingot", 1]]}, 2, () => 0, () => 0, []).short // [["iron_ingot", 2]]
 */
export function planFetch(recipe, batches, have, stock, handRecipes) {
  const fetch = [], prepare = [], short = [], taken = new Map(), take = (spec, n) => taken.set(spec, (taken.get(spec) ?? 0) + n);
  const free = spec => stock(spec) - (taken.get(spec) ?? 0);
  for (const [spec, per] of recipe.in) {
    const need = per * batches - have(spec), fromCrate = Math.min(Math.max(need, 0), free(spec));
    if (fromCrate > 0) take(spec, fromCrate);
    const deficit = need - fromCrate;
    if (deficit <= 0) continue;
    const hand = handRecipes.find(r => r.out === spec), crafts = hand ? Math.ceil(deficit / hand.n) : 0;
    const covered = hand && hand.in.every(([s, n]) => free(s) >= n * crafts);
    if (!covered) { short.push([spec, deficit]); continue; }
    for (const [s, n] of hand.in) take(s, n * crafts);
    prepare.push([spec, crafts]);
  }
  for (const [spec, n] of taken) fetch.push([spec, n]);
  return {fetch, prepare, short};
}

/**
 * Command-free builder. The steps of one working session: take the inputs of `batches` crafts of a product out of the crate (making what a hand recipe can make from what is there), walk to the bench,
 * craft the batches, walk back and put the product in the crate. Refuses, in words, when the crate cannot cover an input.
 *
 * @param {object} o
 * @param {string} o.out - the product's item key
 * @param {number} o.batches - crafts to do (each gives the recipe's `n`)
 * @param {{x: number, y: number, z: number}} o.crate - where the inputs are and the product goes
 * @param {{x: number, y: number, z: number}} o.bench - a station block (the workbench the recipe names)
 * @param {Array} o.recipes - items.js `recipes`
 * @param {(cell) => Array} o.near - walk steps to within reach of a cell
 * @param {Record<string, string>} [o.sources] - a few plain words for where an input could come from, said when the crate lacks it
 * @returns {Array} errand steps
 *
 * @example makeSteps({out: "rnd_arrow", batches: 2, crate: {x: 0, y: 0, z: 0}, bench: {x: 3, y: 0, z: 0}, recipes: [], near: () => []})[0].label // "take what the arrows need out of the crate"
 */
export function makeSteps({out, batches, crate, bench, recipes, near, sources = {}}) {
  const recipe = recipes.find(r => r.out === out && r.station !== "hand") ?? recipes.find(r => r.out === out);
  if (!recipe) throw new ActorRefusal(`there is no recipe for ${out}`);
  const hands = recipes.filter(r => r.station === "hand");
  return [
    {label: `take what the ${out} needs out of the crate`, steps: a => {
      const chest = inventoryOver(a.slotsAt(crate)), {fetch, prepare, short} = planFetch(recipe, batches, s => a.count(s), s => chest.count(s), hands);
      if (short.length) throw new ActorRefusal(`the crate lacks ${short.map(([s, n]) => `${n} ${s}${sources[s] ? ` (${sources[s]})` : ""}`).join(", ")} for ${batches} ${out} craft${batches > 1 ? "s" : ""}`);
      return [
        ...(fetch.length ? near(crate) : []),
        ...fetch.map(([spec, n]) => ({label: `take ${n} ${spec}`, job: b => b.takeJob(crate, spec, n)})),
        ...near(bench),
        ...prepare.flatMap(([key, crafts]) => Array.from({length: crafts}, () => ({label: `make ${key} by hand`, job: b => b.craftJob(hands.find(r => r.out === key)) }))),
      ];
    }},
    ...Array.from({length: batches}, (_, i) => ({label: `craft ${out} (${i + 1} of ${batches})`, job: a => a.craftJob(recipe)})),
    {label: `put the ${out} in the crate`, steps: a => [...near(crate), {label: `put ${a.count(out)} ${out}`, job: b => b.putJob(crate, out, b.count(out))}]},
  ];
}
