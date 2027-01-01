/**
 * The chain of the player's own recipes that makes one item from what a pack and the crates hold: each input the stock cannot cover is made by the recipe that makes it (items.js `recipes`, hand or at a
 * station), down to the raw input that nobody here can make, which is what is short. making.js planFetch does one level by hand recipes only; this goes down the whole chain (a stone wall is 3 stone brick
 * at a bench, a stone brick is 4 stone at a bench, a stone is 2 rubble by hand).
 *
 * Glossary: pool = what the pack and the crates hold of a spec; craft = one use of a recipe (it gives the recipe's `n` of its product); short = the raw inputs the pool cannot give and no recipe makes.
 */

/**
 * Pure function. What it takes to make `count` of an item: the crafts in the order they are done (inputs first), what is taken from the pool, and what is short.
 * A cycle of recipes (an ingot made of a block made of ingots) is cut where it comes round: the item on the path again is short, not made (without the cut the search never ends: a hard technical limit).
 *
 * @param {string} out - item key @param {number} count
 * @param {Array<{out: string, n: number, in: Array<[string, number]>, station: string}>} recipes - items.js `recipes`
 * @param {(spec: string) => number} held - how many the pool holds of a spec (pack and crates together)
 * @returns {{crafts: Array<{recipe: object, times: number}>, take: Array<[string, number]>, short: Array<[string, number]>, stations: string[]}} take: [spec, n] from the pool; stations: the non-hand stations the crafts need, once each
 *
 * @example craftPlan("stone_wall", 1, [{out: "stone_wall", n: 4, in: [["stone_brick", 3]], station: "bench"}, {out: "stone_brick", n: 4, in: [["stone", 4]], station: "bench"}], s => ({stone: 4})[s] ?? 0)
 * // {crafts: [{recipe: stone_brick (4 from 4 stone, bench), times: 1}, {recipe: stone_wall (4 from 3 stone_brick, bench), times: 1}], take: [["stone", 4]], short: [], stations: ["bench"]}
 * @example craftPlan("stone_wall", 1, [{out: "stone_wall", n: 4, in: [["stone_brick", 3]], station: "bench"}], () => 0).short // [["stone_brick", 3]]
 */
export function craftPlan(out, count, recipes, held) {
  let used = new Map(), crafts = [], short = [];
  const path = new Set(), left = spec => held(spec) - (used.get(spec) ?? 0);
  /** Command (on the plan being built). Plans `n` of a spec: the pool first, then the recipe (of those that make it, hand ones first) whose inputs leave the fewest short; a recipe that runs back on the path is not tried again. */
  const need = (spec, n) => {
    const fromPool = Math.min(n, Math.max(0, left(spec)));
    if (fromPool > 0) used.set(spec, (used.get(spec) ?? 0) + fromPool);
    const deficit = n - fromPool;
    if (deficit <= 0) return;
    const options = path.has(spec) ? [] : recipes.filter(r => r.out === spec).sort((a, b) => (b.station === "hand") - (a.station === "hand"));
    if (!options.length) { short.push([spec, deficit]); return; }
    path.add(spec);
    const tries = options.map(recipe => { // each recipe is tried on a copy of the plan so far; the one that leaves the fewest short is kept
      const before = {used, crafts, short}; used = new Map(used); crafts = [...crafts]; short = [...short];
      const times = Math.ceil(deficit / recipe.n);
      for (const [input, per] of recipe.in) need(input, per * times);
      crafts.push({recipe, times});
      const attempt = {used, crafts, short}; ({used, crafts, short} = before);
      return attempt;
    });
    const looped = attempt => attempt.short.filter(([s]) => path.has(s)).length; // a short of something being made higher up is a loop (a brick from a slab from a brick), worse than a raw input that is short
    const best = tries.reduce((a, b) => (looped(b) < looped(a) || (looped(b) === looped(a) && b.short.length < a.short.length) ? b : a));
    path.delete(spec);
    ({used, crafts, short} = best);
  };
  need(out, count);
  return {crafts, take: [...used].filter(([, n]) => n > 0), short, stations: [...new Set(crafts.map(c => c.recipe.station).filter(s => s !== "hand"))]};
}
