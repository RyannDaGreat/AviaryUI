// The craft planner (src/game/craftplan.js): chains of depth 1 to 4, alternatives, recipes that convert back and forth, shared ingredients,
// stations, "not enough", and the real recipes. Run: node tests/craftplan.mjs
import assert from "node:assert/strict";
import {makeCatalog, plansFor, analyze, makeAnalyzer, replay, reachableKeys, planStatus} from "../src/game/craftplan.js";
import {items, recipes, matchesTag} from "../src/game/items.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

const toyTag = (key, tag) => tag === "plank" && key.endsWith("_planks");
const R = (out, n, ins, station = "hand") => ({out, n, in: ins, station});
const toyKeys = ["oak_log", "pine_log", "oak_planks", "pine_planks", "stick", "ore", "ingot", "block", "plate", "gear", "engine", "chest", "ladder", "coal", "sword", "tin_ingot", "bronze"];
const toy = recipes => makeCatalog({recipes, keys: toyKeys, matchesTag: toyTag});
const pack = obj => new Map(Object.entries(obj));
const none = new Set();
const outs = plan => plan.steps.map(s => s.out);

const chain = toy([
  R("oak_planks", 4, [["oak_log", 1]]),
  R("stick", 4, [["#plank", 2]]),
  R("ingot", 1, [["ore", 2]], "kiln"),
  R("plate", 1, [["ingot", 1]], "bench"),
  R("gear", 1, [["plate", 2], ["stick", 1]], "bench"),
  R("engine", 1, [["gear", 2], ["coal", 1]], "forge"),
]);

test("depth 1: one craft from what is held", () => {
  const [plan] = plansFor(chain, "oak_planks", pack({oak_log: 1}), none);
  assert.deepEqual(outs(plan), ["oak_planks"]);
  assert.deepEqual(plan.spent, [["oak_log", 1]]);
  assert.deepEqual(plan.made, {key: "oak_planks", n: 4});
  assert.equal(planStatus(plan), "direct");
});

test("depth 2: planks first, then sticks, with the leftover planks reported", () => {
  const [plan] = plansFor(chain, "stick", pack({oak_log: 1}), none);
  assert.deepEqual(outs(plan), ["oak_planks", "stick"]);
  assert.deepEqual(plan.spent, [["oak_log", 1]]);
  assert.deepEqual(plan.leftovers, [["oak_planks", 2]], "four planks, two used");
  assert.equal(planStatus(plan), "chain");
});

test("depth 3: ore, ingot, plate, each step only uses what came before", () => {
  const [plan] = plansFor(chain, "plate", pack({ore: 2}), new Set(["kiln", "bench"]));
  assert.deepEqual(outs(plan), ["ingot", "plate"]);
  const [three] = plansFor(chain, "gear", pack({ore: 4, oak_log: 1}), new Set(["kiln", "bench"]));
  assert.deepEqual(outs(three).slice(-1), ["gear"]);
  assert.equal(replay(pack({ore: 4, oak_log: 1}), three.steps).ok, true);
});

test("depth 4: engine from ore and a log: ingots, plates, sticks, gears, engine", () => {
  const stock = pack({ore: 8, oak_log: 1, coal: 1}), stations = new Set(["kiln", "bench", "forge"]);
  const [plan] = plansFor(chain, "engine", stock, stations);
  assert.ok(plan, "a plan exists");
  assert.equal(plan.steps.at(-1).out, "engine");
  assert.deepEqual(plan.missing, []);
  const order = outs(plan);
  assert.ok(order.indexOf("ingot") < order.indexOf("plate") && order.indexOf("plate") < order.indexOf("gear") && order.indexOf("gear") < order.indexOf("engine"));
  assert.equal(plan.steps.find(s => s.out === "ingot").times, 8 / 2, "four ingots: two ore each");
  assert.equal(replay(stock, plan.steps).ok, true);
  assert.equal(planStatus(plan), "chain");
});

test("not enough: one ore short, or no coal, gives no plan", () => {
  const stations = new Set(["kiln", "bench", "forge"]);
  assert.deepEqual(plansFor(chain, "engine", pack({ore: 7, oak_log: 1, coal: 1}), stations), [], "7 ore is one short of four ingots");
  assert.deepEqual(plansFor(chain, "engine", pack({ore: 8, oak_log: 1}), stations), [], "no coal, and coal is not made");
  assert.deepEqual(plansFor(chain, "stick", new Map(), none), [], "an empty pack");
});

test("shared ingredients are counted once: five planks cannot make sticks and a chest that need six", () => {
  const cat = toy([R("oak_planks", 4, [["oak_log", 1]]), R("stick", 4, [["#plank", 2]]), R("chest", 1, [["#plank", 4]], "bench"), R("ladder", 1, [["stick", 3], ["chest", 1]], "bench")]);
  const bench = new Set(["bench"]);
  assert.deepEqual(plansFor(cat, "ladder", pack({oak_planks: 5}), bench), [], "needs 2 + 4 planks, has 5");
  const [ok] = plansFor(cat, "ladder", pack({oak_planks: 6}), bench);
  assert.deepEqual(outs(ok), ["stick", "chest", "ladder"]);
  assert.deepEqual(ok.spent, [["oak_planks", 6]]);
  assert.deepEqual(ok.leftovers, [["stick", 1]], "a batch of sticks is four, three are used");
});

test("surplus from one step feeds a later step: one log makes planks for the sticks and the chest", () => {
  const cat = toy([R("oak_planks", 4, [["oak_log", 1]]), R("stick", 4, [["#plank", 2]]), R("chest", 1, [["#plank", 2]], "bench"), R("ladder", 1, [["stick", 1], ["chest", 1]], "bench")]);
  const [plan] = plansFor(cat, "ladder", pack({oak_log: 1}), new Set(["bench"]));
  assert.deepEqual(plan.spent, [["oak_log", 1]]);
  assert.equal(plan.steps.filter(s => s.out === "oak_planks").reduce((n, s) => n + s.times, 0), 1, "one batch of planks, not two");
});

test("alternative ingredients give several plans: pine or oak", () => {
  const stock = pack({oak_log: 1, pine_log: 1});
  const cat = toy([R("oak_planks", 4, [["oak_log", 1]]), R("pine_planks", 4, [["pine_log", 1]]), R("stick", 4, [["#plank", 2]])]);
  const plans = plansFor(cat, "stick", stock, none);
  assert.equal(plans.length, 2);
  assert.deepEqual(plans.map(p => p.spent[0][0]).sort(), ["oak_log", "pine_log"]);
});

test("alternative recipes for one item give several plans, cheapest first", () => {
  const cat = toy([R("bronze", 1, [["ingot", 3]], "forge"), R("bronze", 2, [["ingot", 1], ["tin_ingot", 1]], "forge"), R("ingot", 1, [["ore", 1]], "kiln")]);
  const plans = plansFor(cat, "bronze", pack({ore: 3, tin_ingot: 1}), new Set(["forge", "kiln"]));
  assert.equal(plans.length, 2);
  assert.equal(plans[0].spent.reduce((s, [, n]) => s + n, 0) <= plans[1].spent.reduce((s, [, n]) => s + n, 0), true, "ranked by what it spends");
  assert.notDeepEqual(plans[0].steps.map(s => s.recipe), plans[1].steps.map(s => s.recipe));
});

test("a recipe that converts back and forth does not loop", () => {
  const cat = toy([R("block", 1, [["ingot", 9]]), R("ingot", 9, [["block", 1]])]);
  assert.deepEqual(outs(plansFor(cat, "block", pack({ingot: 9}), none)[0]), ["block"]);
  assert.deepEqual(outs(plansFor(cat, "ingot", pack({block: 1}), none)[0]), ["ingot"]);
  assert.deepEqual(plansFor(cat, "block", pack({ingot: 5}), none), [], "5 ingots cannot be made into 9 by melting blocks that need ingots");
  assert.deepEqual(plansFor(cat, "block", pack({}), none), []);
  const everything = analyze(cat, pack({ingot: 9}), none);
  assert.ok(everything.has("block") && everything.has("ingot"), "both ways found, and analyze finishes");
});

test("a longer cycle with a way in still ends: a makes b makes c makes a", () => {
  const cat = makeCatalog({recipes: [R("b", 1, [["a", 1]]), R("c", 1, [["b", 1]]), R("a", 1, [["c", 1]])], keys: ["a", "b", "c"], matchesTag: () => false});
  assert.deepEqual(outs(plansFor(cat, "c", new Map([["a", 1]]), none)[0]), ["b", "c"]);
  assert.deepEqual(plansFor(cat, "c", new Map(), none), []);
});

test("stations: a plan that needs a bench you are not at says so, and a nearer plan wins", () => {
  const [far] = plansFor(chain, "plate", pack({ore: 2}), new Set(["kiln"]));
  assert.deepEqual(far.stations, ["kiln", "bench"]);
  assert.deepEqual(far.missing, ["bench"]);
  assert.equal(planStatus(far), "station");
  const cat = toy([R("sword", 1, [["ingot", 2]], "forge"), R("sword", 1, [["ingot", 4]]), R("ingot", 1, [["ore", 1]])]);
  const [best] = plansFor(cat, "sword", pack({ingot: 4}), none);
  assert.deepEqual(best.missing, [], "the by-hand recipe is ranked above the forge one");
  const [onlyForge] = plansFor(cat, "sword", pack({ingot: 2}), none);
  assert.deepEqual(onlyForge.missing, ["forge"]);
});

test("analyze: status of every item, direct, chain, station", () => {
  const stock = pack({oak_log: 1, ore: 2});
  const result = analyze(chain, stock, new Set(["kiln"]));
  assert.equal(result.get("oak_planks").status, "direct");
  assert.equal(result.get("stick").status, "chain");
  assert.equal(result.get("ingot").status, "direct");
  assert.equal(result.get("plate").status, "station", "a bench is not in reach");
  assert.deepEqual(result.get("plate").best.missing, ["bench"]);
  assert.equal(result.has("engine"), false, "no coal");
  assert.equal(analyze(chain, new Map(), none).size, 0);
});

test("reachableKeys is an upper bound: everything analyze finds is in it", () => {
  const stock = pack({oak_log: 1, ore: 8, coal: 1});
  const reach = reachableKeys(chain, stock);
  for (const key of analyze(chain, stock, new Set(["kiln", "bench", "forge"])).keys()) assert.ok(reach.has(key), key);
});

test("the analyzer remembers: the same pack is answered from memory, a changed pack is searched again", () => {
  const analyzer = makeAnalyzer(chain);
  const a = analyzer.summary(pack({oak_log: 1}), none);
  assert.equal(analyzer.summary(pack({oak_log: 1}), none), a, "same object back");
  const b = analyzer.summary(pack({oak_log: 2}), none);
  assert.notEqual(a, b);
  const p = analyzer.plans("stick", pack({oak_log: 2}), none);
  assert.equal(analyzer.plans("stick", pack({oak_log: 2}), none), p, "plans of one item are remembered too");
  assert.ok(p.length >= 1 && p[0].steps.at(-1).out === "stick");
});

// ---------- the real recipes ----------
const keys = items.filter(d => d && !d.replacedBy).map(d => d.key);
const real = makeCatalog({recipes, keys, matchesTag});
const ALL_STATIONS = new Set(recipes.map(r => r.station));

test("real recipes: logs make sticks through planks (a tag ingredient), and every plan replays", () => {
  const stock = pack({oak_log: 1});
  const [plan] = plansFor(real, "stick", stock, none);
  assert.deepEqual(outs(plan), ["oak_planks", "stick"]);
  for (const plan of analyze(real, pack({oak_log: 6, stone: 20, fiber: 4, copper_lump: 3, coal: 3}), ALL_STATIONS).values()) {
    assert.equal(replay(pack({oak_log: 6, stone: 20, fiber: 4, copper_lump: 3, coal: 3}), plan.best.steps).ok, true, plan.key);
  }
});

test("real recipes: a bench item needs the bench, and says so without one", () => {
  const stock = pack({oak_log: 4});
  const without = analyze(real, stock, none), withBench = analyze(real, stock, new Set(["bench"]));
  assert.equal(without.get("workbench").status, "chain");
  assert.equal(without.get("ladder").status, "station");
  assert.deepEqual(without.get("ladder").best.missing, ["bench"]);
  assert.equal(withBench.get("ladder").status, "chain");
});

test("real recipes: every plan of a rich pack is valid, stays within the pack, and reports a consistent spent/leftover", () => {
  const raw = keys.filter(k => !real.byOut.has(k)).slice(0, 36);
  const stock = new Map(raw.map(k => [k, 20]));
  const result = analyze(real, stock, ALL_STATIONS);
  assert.ok(result.size > 20, `${result.size} items reachable`);
  for (const {key} of result.values()) {
    for (const plan of plansFor(real, key, stock, ALL_STATIONS)) {
      const {ok, end} = replay(stock, plan.steps);
      assert.ok(ok, `${key} replays`);
      for (const [k, n] of plan.spent) assert.ok((stock.get(k) ?? 0) >= n, `${key}: spends ${n} ${k} of ${stock.get(k) ?? 0}`);
      for (const [k, n] of plan.leftovers) assert.equal((end.get(k) ?? 0) - (stock.get(k) ?? 0), n + (k === key ? plan.made.n : 0), `${key}: leftover ${k}`);
    }
  }
});

test("speed: the whole list for a full pack in well under a second, and again from memory in no time", () => {
  const raw = keys.filter(k => !real.byOut.has(k)).slice(0, 36);
  const stock = new Map(raw.map(k => [k, 50]));
  analyze(real, stock, ALL_STATIONS);  // warm up the JIT
  const t0 = performance.now(), result = analyze(real, stock, ALL_STATIONS), ms = performance.now() - t0;
  const analyzer = makeAnalyzer(real);
  analyzer.summary(stock, ALL_STATIONS);
  const t1 = performance.now(); analyzer.summary(stock, ALL_STATIONS); const again = performance.now() - t1;
  console.log(`   ${keys.length} items, ${recipes.length} recipes, ${result.size} reachable: ${ms.toFixed(1)} ms; the same pack again: ${again.toFixed(3)} ms`);
  assert.ok(ms < 500, `${ms} ms`);
  assert.ok(again < 5);
});

// ---------- the glue: the pack as a stock, room check, running a plan through game.craft ----------
const glue = await import("../src/game/craftplanrun.js");
const {stockOf, packProblem, runSteps, plansOf, reachable} = glue;
const {craftRows} = await import("../src/game/craftlist.js");
const {Inventory, TOTAL_SLOTS} = await import("../src/game/inventory.js");
const {ITEM} = await import("../src/game/items.js");

/** A game with just what the glue touches: an inventory, stations, and craft() as game.js does it (canCraft, craft, count of crafts). */
const fakeGame = (held, stations = []) => {
  const inventory = new Inventory();
  for (const [key, n] of Object.entries(held)) inventory.add(ITEM[key], n);
  const st = new Set(stations);
  return {inventory, stations: () => st, craft(recipe) { if (!inventory.canCraft(recipe, st)) return 0; inventory.craft(recipe); return 1; }};
};

test("glue: the pack becomes a stock, and plans come from the real recipes", () => {
  const game = fakeGame({oak_log: 2, pine_log: 1});
  assert.deepEqual([...stockOf(game.inventory)].sort(), [["oak_log", 2], ["pine_log", 1]]);
  assert.equal(reachable(game).get("stick").status, "chain");
  const plans = plansOf(game, "stick");
  assert.ok(plans.length >= 2, "oak and pine");
});

test("glue: running a plan crafts every step with the planned items and leaves the leftovers", () => {
  const game = fakeGame({oak_log: 1});
  const [plan] = plansOf(game, "stick");
  assert.equal(packProblem(game.inventory, plan), "");
  assert.equal(runSteps(game, plan.steps), plan.steps.length);
  assert.equal(game.inventory.count("stick"), 4);
  assert.equal(game.inventory.count("oak_planks"), 2);
  assert.equal(game.inventory.count("oak_log"), 0);
});

test("glue: a plan names exact items: with oak and pine planks held, it uses the ones it chose, not 'any planks'", () => {
  const game = fakeGame({oak_planks: 1, pine_planks: 1});
  const [plan] = plansOf(game, "stick");
  assert.deepEqual(plan.steps.length, 1);
  assert.deepEqual(plan.steps[0].uses.map(([k]) => k).sort(), ["oak_planks", "pine_planks"]);
  assert.equal(runSteps(game, plan.steps), 1);
  assert.equal(game.inventory.count("stick"), 4);
});

test("glue: a step that cannot run stops the run and leaves the rest alone", () => {
  const game = fakeGame({oak_log: 1});
  const [plan] = plansOf(game, "stick");
  game.inventory.remove("oak_log", 1);  // the pack changed after the plan was made
  assert.equal(runSteps(game, plan.steps), 0);
  assert.equal(game.inventory.count("stick"), 0);
});

test("glue: a full pack is refused before anything is crafted", () => {
  const game = fakeGame({oak_log: 1});
  for (let i = 0; i < TOTAL_SLOTS; i++) if (!game.inventory.slots[i]) game.inventory.slots[i] = {id: ITEM.bedrock ?? ITEM.stone, n: 1, ...{}};
  const [plan] = plansOf(game, "stick");
  assert.match(packProblem(game.inventory, plan), /room/i);
});

test("words: amounts, steps and the chip of a plan", () => {
  const run = glue;
  assert.equal(run.amountsText([["oak_log", 2], ["coal", 1]]), "Oak Log x2, Coal x1");
  assert.equal(run.amountsText([]), "nothing");
  assert.equal(run.stepsText(1), "1 step");
  assert.deepEqual(run.chipOf({steps: [{}, {}, {}], missing: []}), {text: "3 steps", short: "3 steps", bad: false});
  assert.deepEqual(run.chipOf({steps: [{}], missing: ["forge"]}), {text: "Needs forge", short: "Needs forge, 1 step", bad: true});
  assert.equal(run.stationsText({stations: [], missing: []}), "By hand");
  assert.equal(run.stationsText({stations: ["bench"], missing: []}), "At the workbench");
});

test("craft list: chain rows come after what can be made now, fewest steps first, a missing station last", () => {
  const game = fakeGame({oak_log: 4, copper_ingot: 2, coal: 1});
  const reach = reachable(game);
  const rows = craftRows(recipes, game.inventory, game.stations(), {reach});
  assert.ok(rows.length > 0 && rows[0].can, "what can be made now is first");
  const firstChain = rows.findIndex(x => x.chain), lastCan = rows.map(x => x.can).lastIndexOf(true);
  assert.ok(firstChain > lastCan, "chains after the craftable");
  const chains = rows.filter(x => x.chain);
  assert.ok(chains.length > 0 && chains.every(x => x.chain.best.steps.at(-1).recipe === x.r));
  const inReach = chains.filter(x => x.chain.status === "chain").length;
  assert.ok(chains.slice(0, inReach).every(x => x.chain.status === "chain"), "chains in reach before chains that need a station");
  assert.ok(chains.slice(0, inReach).every((x, i, all) => i === 0 || all[i - 1].chain.best.steps.length <= x.chain.best.steps.length), "fewest steps first");
  assert.equal(craftRows(recipes, game.inventory, game.stations()).some(x => x.chain), false, "no chains without the planner");
});

console.log(`${passed} tests passed`);
