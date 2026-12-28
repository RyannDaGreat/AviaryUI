/**
 * The craft planner: from what the player holds, find every item that can be made, directly or through a chain of crafts, and the
 * plans (ordered crafts) that make it. Pure data in, plain objects out; no game state, no items.js (craftplanrun.js is the glue).
 *
 * Words used here:
 *  - stock: a Map of item key to count (the pack). Tags ("#plank") are ingredient specs that match several item keys.
 *  - catalog: the recipes indexed by product, plus the tag rules (`makeCatalog`).
 *  - plan: {target, steps, made, spent, leftovers, stations, missing}. A step is one recipe crafted `times` times, in an order where
 *    every step only uses things the pack or an earlier step provides. Steps use concrete item keys (a tag is resolved), so a plan replays exactly.
 *
 * How the search works: obtaining N of a thing takes what the stock holds first, then crafts the shortfall (trying each recipe, and each
 * item a tag matches). Taking from the stock removes it, so an ingredient shared by two steps is never counted twice, and the surplus of a
 * craft (planks come four to a log) goes back to the stock for later steps. An item already being made higher in the chain cannot be made
 * again below it: that is what stops recipes that convert back and forth (ingot to block to ingot) from looping.
 * Limitation: the stock is taken greedily, so a plan that would need to craft something the pack already holds, to free the held one for
 * another step, is not found. Plans it does return are always valid (`replay` checks them).
 */

/**
 * Hard technical limits of the search, not game rules. Each item can have many plans (every tag match times every recipe, per step), so the
 * number of ways grows exponentially with the chain; these bound the time spent per item and keep the planner fast when the pack changes.
 */
export const SEARCH_SOLUTIONS = 24;  // plans collected per item before ranking
export const SEARCH_NODES = 3000;    // search steps per item
export const PLANS_KEPT = 6;         // best plans kept per item (ranked)

/**
 * Pure function. The recipes indexed by product, with the tag rules.
 *
 * @param {{recipes: Array<{out: string, n: number, in: Array<[string, number]>, station: string}>, keys: string[], matchesTag: (key: string, tag: string) => boolean}} source
 * @returns {{byOut: Map<string, object[]>, keys: string[], matches: Function, tagKeys: (tag: string) => string[]}}
 *
 * @example makeCatalog({recipes: [{out: "stick", n: 4, in: [["#plank", 2]], station: "hand"}], keys: ["stick", "oak_planks"], matchesTag: (k, t) => t === "plank" && k.endsWith("_planks")}).tagKeys("plank") // ["oak_planks"]
 */
export function makeCatalog({recipes, keys, matchesTag}) {
  const byOut = new Map(), tags = new Map();
  for (const r of recipes) { if (!byOut.has(r.out)) byOut.set(r.out, []); byOut.get(r.out).push(r); }
  const tagKeys = tag => { if (!tags.has(tag)) tags.set(tag, keys.filter(k => matchesTag(k, tag))); return tags.get(tag); };
  return {byOut, keys, matches: matchesTag, tagKeys};
}

/** Pure function. The item keys an ingredient spec stands for. @example keysOf(cat, "stone") // ["stone"] */
const keysOf = (cat, spec) => spec.startsWith("#") ? cat.tagKeys(spec.slice(1)) : [spec];

/**
 * Pure function. How many of a key or tag the stock holds.
 * @example stockCount(cat, new Map([["oak_planks", 3], ["pine_planks", 2]]), "#plank") // 5
 */
export function stockCount(cat, stock, spec) {
  if (!spec.startsWith("#")) return stock.get(spec) ?? 0;
  const tag = spec.slice(1);
  let total = 0;
  for (const [key, n] of stock) if (cat.matches(key, tag)) total += n;
  return total;
}

/**
 * Pure function. Takes up to n of a spec out of the stock (the biggest matching pile first); the stock is not changed, a new one comes back.
 *
 * @param {object} cat
 * @param {Map<string, number>} stock
 * @param {string} spec - item key or "#tag"
 * @param {number} n
 * @returns {{stock: Map<string, number>, taken: Array<[string, number]>, short: number}} short: how many could not be taken
 *
 * @example takeStock(cat, new Map([["oak_planks", 3]]), "#plank", 5) // {stock: Map {}, taken: [["oak_planks", 3]], short: 2}
 */
export function takeStock(cat, stock, spec, n) {
  const next = new Map(stock), taken = [];
  let left = n;
  const piles = [...stock].filter(([key]) => spec.startsWith("#") ? cat.matches(key, spec.slice(1)) : key === spec).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (const [key, have] of piles) {
    if (left <= 0) break;
    const take = Math.min(have, left);
    taken.push([key, take]); left -= take;
    if (have === take) next.delete(key); else next.set(key, have - take);
  }
  return {stock: next, taken, short: left};
}

/** Pure function. A new stock with n more of a key. @example addStock(new Map(), "stick", 4).get("stick") // 4 */
export function addStock(stock, key, n) {
  const next = new Map(stock);
  next.set(key, (next.get(key) ?? 0) + n);
  return next;
}

/**
 * Pure function. Adds up repeated keys in a list of [key, n].
 * @example mergeUses([["stone", 2], ["coal", 1], ["stone", 3]]) // [["stone", 5], ["coal", 1]]
 */
export function mergeUses(uses) {
  const total = new Map();
  for (const [key, n] of uses) total.set(key, (total.get(key) ?? 0) + n);
  return [...total];
}

/**
 * Pure function. The keys that could be made or held at all, ignoring how many: a loose upper bound that skips hopeless items fast.
 * An item is reachable when one of its recipes has every ingredient either held in the needed amount or itself reachable.
 *
 * @param {object} cat
 * @param {Map<string, number>} stock
 * @returns {Set<string>}
 *
 * @example reachableKeys(cat, new Map([["oak_log", 1]])).has("stick") // true: log, planks, stick
 */
export function reachableKeys(cat, stock) {
  const ok = new Set();
  const has = ([spec, n]) => stockCount(cat, stock, spec) >= n || keysOf(cat, spec).some(k => ok.has(k));
  for (let grew = true; grew;) {
    grew = false;
    for (const [out, recipes] of cat.byOut) if (!ok.has(out) && recipes.some(r => r.in.every(has))) { ok.add(out); grew = true; }
  }
  return ok;
}

/* ---------- the search ---------- */

/**
 * Pure function. Whether the search may use a recipe: its station is in reach, or the search does not care (`ctx.stations` is null).
 * @example usable({stations: new Set(["bench"])}, {station: "forge"}) // false
 */
const usable = (ctx, recipe) => !ctx.stations || recipe.station === "hand" || ctx.stations.has(recipe.station);

/**
 * Query (counts into the search budget `ctx`). Ways to obtain n of a spec: from the stock, then by crafting the shortfall (not when `ctx.direct`).
 * Yields {st, taken}.
 */
function* obtain(ctx, spec, n, st, path) {
  if (++ctx.nodes > SEARCH_NODES) return;
  const {stock, taken, short} = takeStock(ctx.cat, st.stock, spec, n);
  if (!short) { yield {st: {...st, stock}, taken}; return; }
  if (ctx.direct) return;
  for (const key of keysOf(ctx.cat, spec)) {
    if (path.has(key) || !ctx.reach.has(key)) continue;
    for (const recipe of ctx.cat.byOut.get(key) ?? []) {
      if (!usable(ctx, recipe)) continue;
      for (const made of craftSteps(ctx, recipe, Math.ceil(short / recipe.n), {...st, stock}, path)) {
        const more = takeStock(ctx.cat, made.stock, key, short);  // the craft just put at least `short` of this key in the stock
        yield {st: {...made, stock: more.stock}, taken: [...taken, ...more.taken]};
      }
    }
  }
}

/** Query. Ways to craft a recipe `times` times: obtain each ingredient in turn, then add the step. Yields states {stock, steps}. */
function* craftSteps(ctx, recipe, times, st, path) {
  yield* withIngredients(ctx, recipe, times, 0, st, new Set(path).add(recipe.out), []);
}

function* withIngredients(ctx, recipe, times, i, st, path, uses) {
  if (i === recipe.in.length) {
    const makes = recipe.n * times;
    yield {stock: addStock(st.stock, recipe.out, makes), steps: [...st.steps, {recipe, out: recipe.out, times, makes, station: recipe.station, uses: mergeUses(uses)}]};
    return;
  }
  const [spec, n] = recipe.in[i];
  for (const got of obtain(ctx, spec, n * times, st, path)) yield* withIngredients(ctx, recipe, times, i + 1, got.st, path, [...uses, ...got.taken]);
}

/**
 * Pure function. Plays a list of steps against a stock and says whether every step had what it used.
 *
 * @param {Map<string, number>} stock - the starting stock (not changed)
 * @param {Array<{out: string, makes: number, uses: Array<[string, number]>}>} steps
 * @returns {{ok: boolean, end: Map<string, number>, failedAt: number}} failedAt: index of the first step that lacked something, or -1
 *
 * @example replay(new Map([["oak_log", 1]]), [{out: "oak_planks", makes: 4, uses: [["oak_log", 1]]}]).end.get("oak_planks") // 4
 * @example replay(new Map(), [{out: "oak_planks", makes: 4, uses: [["oak_log", 1]]}]).failedAt // 0
 */
export function replay(stock, steps) {
  let now = stock;
  for (let i = 0; i < steps.length; i++) {
    let next = now;
    for (const [key, n] of steps[i].uses) {
      const {stock: after, short} = takeStock({matches: () => false}, next, key, n);
      if (short) return {ok: false, end: now, failedAt: i};
      next = after;
    }
    now = addStock(next, steps[i].out, steps[i].makes);
  }
  return {ok: true, end: now, failedAt: -1};
}

/**
 * Pure function. Joins steps that craft the same recipe one after another into one step with a bigger `times` (two plank batches in a row
 * are one craft of two). Only neighbours merge, so the order stays valid.
 *
 * @param {Array<{recipe: object, times: number, makes: number, uses: Array<[string, number]>}>} steps
 * @returns {Array<object>}
 *
 * @example mergeNeighbours([{recipe: "r", times: 1, makes: 4, uses: [["log", 1]]}, {recipe: "r", times: 1, makes: 4, uses: [["log", 1]]}]).map(s => [s.times, s.makes]) // [[2, 8]]
 */
export function mergeNeighbours(steps) {
  const merged = [];
  for (const step of steps) {
    const last = merged[merged.length - 1];
    if (last && last.recipe === step.recipe) merged[merged.length - 1] = {...last, times: last.times + step.times, makes: last.makes + step.makes, uses: mergeUses([...last.uses, ...step.uses])};
    else merged.push(step);
  }
  return merged;
}

/**
 * Pure function. Turns the steps of a finished search into a plan: what it spends, what it makes, what is left over, which stations it needs.
 *
 * @param {string} target
 * @param {Array<object>} found - steps as the search made them
 * @param {Map<string, number>} stock - the starting stock
 * @param {Set<string>} stations - stations in reach
 * @returns {{target: string, steps: object[], made: {key: string, n: number}, spent: Array<[string, number]>, leftovers: Array<[string, number]>, stations: string[], missing: string[]}}
 *   spent: taken from the pack, net. leftovers: extra items the steps produce beyond the target (the rest of a batch).
 */
function makePlan(target, found, stock, stations) {
  const steps = mergeNeighbours(found);
  const {end} = replay(stock, steps);
  const made = {key: target, n: steps[steps.length - 1].makes};
  const spent = [], leftovers = [];
  for (const key of new Set([...stock.keys(), ...end.keys()])) {
    const delta = (end.get(key) ?? 0) - (stock.get(key) ?? 0) - (key === target ? made.n : 0);
    if (delta < 0) spent.push([key, -delta]); else if (delta > 0) leftovers.push([key, delta]);
  }
  const needed = [...new Set(steps.map(s => s.station).filter(s => s !== "hand"))];
  return {target, steps, made, spent, leftovers, stations: needed, missing: needed.filter(s => !stations.has(s))};
}

/** Pure function. A signature that is equal for two plans that do the same crafts with the same items. */
const planSignature = plan => plan.steps.map(s => `${s.out}x${s.times}[${s.uses.map(([k, n]) => `${k}:${n}`).join(",")}]`).join(";");

/** Pure function. Orders plans best first: fewest missing stations, then fewest crafts, then least spent from the pack. */
const rankPlans = plans => plans.sort((a, b) => a.missing.length - b.missing.length || a.steps.length - b.steps.length
  || a.spent.reduce((s, [, n]) => s + n, 0) - b.spent.reduce((s, [, n]) => s + n, 0));

/**
 * Query (spends search budget but changes nothing). The plans that make one batch of an item, best first.
 *
 * @param {object} cat - from `makeCatalog`
 * @param {string} target - item key
 * @param {Map<string, number>} stock
 * @param {Set<string>} stations - stations in reach ("bench", "kiln", "forge")
 * @param {{reach?: Set<string>, solutions?: number, ready?: boolean, direct?: boolean}} [options] - reach: `reachableKeys(cat, stock)` when the caller has it;
 *   solutions: stop after this many plans; ready: only plans whose stations are all in reach; direct: only a single craft from the pack
 * @returns {Array<ReturnType<typeof makePlan>>} empty when the pack cannot get there
 *
 * @example plansFor(cat, "stick", new Map([["oak_log", 1]]), new Set())[0].steps.map(s => s.out) // ["oak_planks", "stick"]
 */
export function plansFor(cat, target, stock, stations, {reach = reachableKeys(cat, stock), solutions = SEARCH_SOLUTIONS, ready = false, direct = false} = {}) {
  const ctx = {cat, reach, nodes: 0, stations: ready ? stations : null, direct};
  const found = new Map();
  for (const recipe of cat.byOut.get(target) ?? []) {
    if (!usable(ctx, recipe)) continue;
    for (const done of craftSteps(ctx, recipe, 1, {stock, steps: []}, new Set())) {
      const plan = makePlan(target, done.steps, stock, stations);
      found.set(planSignature(plan), plan);
      if (found.size >= solutions) break;
    }
    if (found.size >= solutions || ctx.nodes > SEARCH_NODES) break;
  }
  return rankPlans([...found.values()]).slice(0, PLANS_KEPT);
}

/**
 * Pure function. Words for a plan: "direct" (one craft, stations in reach), "chain" (several crafts, stations in reach),
 * "station" (it needs a station that is not in reach).
 *
 * @example planStatus({steps: [{}], missing: []}) // "direct"
 * @example planStatus({steps: [{}, {}], missing: []}) // "chain"
 * @example planStatus({steps: [{}], missing: ["forge"]}) // "station"
 */
export const planStatus = best => best.missing.length ? "station" : best.steps.length === 1 ? "direct" : "chain";

/**
 * Query. Every item that can be made from the stock, each with one plan that shows how (the fastest to find; `plansFor` lists them all).
 * Per item: first a single craft from the pack, then a chain with stations in reach, then any chain (so it can say "needs a forge").
 *
 * @param {object} cat
 * @param {Map<string, number>} stock
 * @param {Set<string>} stations
 * @returns {Map<string, {key: string, status: "direct"|"chain"|"station", best: object}>}
 *
 * @example analyze(cat, new Map([["oak_log", 2]]), new Set()).get("stick").status // "chain"
 */
export function analyze(cat, stock, stations) {
  const reach = reachableKeys(cat, stock), result = new Map();
  const attempts = [{direct: true, ready: true}, {ready: true}, {}];  // cheapest question first; the first one with an answer decides
  for (const target of cat.byOut.keys()) {
    if (!reach.has(target)) continue;
    for (const attempt of attempts) {
      const [best] = plansFor(cat, target, stock, stations, {reach, solutions: 1, ...attempt});
      if (best) { result.set(target, {key: target, status: planStatus(best), best}); break; }
    }
  }
  return result;
}

/**
 * Query. `analyze` with a memory: asking again with the same pack and stations returns the last answer without searching.
 * The pack changes often (every pickup); the answer only when the counts or stations change.
 *
 * @param {object} cat
 * @returns {{summary: (stock: Map<string, number>, stations: Set<string>) => ReturnType<typeof analyze>, plans: (target: string, stock: Map<string, number>, stations: Set<string>) => object[]}}
 *   summary: every makeable item with its status. plans: all plans of one item (searched on first ask, then remembered for this pack)
 */
export function makeAnalyzer(cat) {
  let lastSig = null, summary = null, detail = new Map();
  const sync = (stock, stations) => {
    const sig = `${[...stock].sort().join("|")}#${[...stations].sort().join(",")}`;
    if (sig !== lastSig) { summary = analyze(cat, stock, stations); detail = new Map(); lastSig = sig; }
  };
  return {
    summary: (stock, stations) => { sync(stock, stations); return summary; },
    plans: (target, stock, stations) => {
      sync(stock, stations);
      if (!detail.has(target)) detail.set(target, plansFor(cat, target, stock, stations));
      return detail.get(target);
    },
  };
}
